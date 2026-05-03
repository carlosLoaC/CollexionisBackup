/**
 * API Cliente para Inventory Service
 *
 * ARCHITECTURE: Contract-first (PascalCase wire contract)
 * - Contracts define backend shapes (PascalCase)
 * - API boundary validates with Zod parsers
 * - UI compatibility projection is direct in this client
 */

import { getApiBase, httpClient } from './client';
import {
  parseCollection,
  parseCollectionItemsWithUserData,
  parseCollectionList,
  parseItem,
  parseItemList,
} from '../contracts/inventory.contracts';
import type {
  CollectionItemsWithUserDataResponse,
  CreateUserCollectionRequest,
  CreateUserItemRequest,
  UpdateUserCollectionRequest,
  UpdateUserItemRequest,
  UserCollectionResponse,
  UserItemResponse,
} from '../contracts/inventory.contracts';
import type { DisplayCollection, DisplayItem } from '../models/inventory.models';

type InventoryCollectionUpdateInput = Partial<DisplayCollection> &
  Partial<UpdateUserCollectionRequest> & {
    inventoryPrimaryImageUrl?: string;
    inventoryImages?: unknown;
    InventoryImages?: unknown;
  };

type InventoryItemUpdateInput = Partial<DisplayItem> &
  Partial<UpdateUserItemRequest> & {
    inventoryPrimaryImageUrl?: string;
    inventoryImages?: unknown;
    InventoryImages?: unknown;
  };

type InventoryImageRequestList = Array<{
      url: string;
      isPrimary?: boolean;
      altText?: string;
      sortOrder?: number;
      visibility?: string;
      source?: string;
    }>;

const base = () => getApiBase('inventory', 'inventory');

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function imageUrlFromUnknown(value: unknown): string {
  if (typeof value === 'string') return value;
  if (isRecord(value) && typeof value.url === 'string') return value.url;
  return '';
}

export function mapInventoryCollectionContractToDisplay(contract: UserCollectionResponse): DisplayCollection {
  const collectionName = contract.Collection?.Name;
  const displayName = contract.Nickname || collectionName || 'Collection';
  const inventoryImages = Array.isArray(contract.InventoryImages)
    ? contract.InventoryImages
    : [];
  const images = inventoryImages
    .map((entry) => String(entry?.url || '').trim())
    .filter(Boolean);
  const primaryImageUrl =
    contract.InventoryPrimaryImageUrl ||
    images?.[0] ||
    contract.Collection?.PrimaryImageUrl ||
    contract.Collection?.ImageUrl;

  return {
    id: contract.Id,
    userId: contract.UserId,
    collectionId: contract.CollectionId,
    status: contract.Status,
    acquisitionType: contract.AcquisitionType,
    condition: contract.Condition,
    nickname: contract.Nickname || undefined,
    name: collectionName || undefined,
    imageUrl: primaryImageUrl || undefined,
    year: contract.Collection?.Year,
    rarity: contract.Collection?.Rarity || undefined,
    publisherName:
      contract.PublisherName ||
      contract.Collection?.PublisherName ||
      contract.Collection?.Publisher?.Name ||
      undefined,
    collectionTagName:
      contract.CollectionTagName ||
      contract.Collection?.CollectionTagName ||
      contract.Collection?.CollectionTag?.Name ||
      undefined,
    tagName:
      contract.TagName ||
      contract.Collection?.TagName ||
      contract.Collection?.CollectionTag?.Name ||
      undefined,
    pricePaid: contract.PricePaid,
    currency: contract.Currency || undefined,
    currentEstimatedValue: contract.CurrentEstimatedValue,
    location: contract.Location || undefined,
    notes: contract.Notes || undefined,
    specialCharacteristics: contract.SpecialCharacteristics || undefined,
    createdAt: new Date(contract.CreatedAt),
    updatedAt: new Date(contract.UpdatedAt),
    collection: contract.Collection
      ? {
          id: contract.Collection.Id,
          name: contract.Collection.Name,
          slug: contract.Collection.Slug || undefined,
          description: contract.Collection.Description || undefined,
          primaryImageUrl: contract.Collection.PrimaryImageUrl || undefined,
          imageUrl: contract.Collection.ImageUrl || undefined,
          year: contract.Collection.Year,
          totalItems: contract.Collection.TotalItems,
          rarity: contract.Collection.Rarity || undefined,
          publisherName:
            contract.Collection.PublisherName ||
            contract.Collection.Publisher?.Name ||
            undefined,
          collectionTagName:
            contract.Collection.CollectionTagName ||
            contract.Collection.CollectionTag?.Name ||
            undefined,
          tagName:
            contract.Collection.TagName ||
            contract.Collection.CollectionTag?.Name ||
            undefined,
          publisher: contract.Collection.Publisher
            ? {
                id: contract.Collection.Publisher.Id,
                name: contract.Collection.Publisher.Name,
              }
            : undefined,
          collectionTag: contract.Collection.CollectionTag
            ? {
                name: contract.Collection.CollectionTag.Name || undefined,
              }
            : undefined,
        }
      : undefined,
    displayName,
    isEditable: contract.Status !== 'Trading',
    completionPercentage: contract.completionPercentage,
    ownedItemsCount: contract.ownedItemsCount,
    missingItemsCount: contract.missingItemsCount,
    totalItemsCount: contract.totalItemsCount,
    copiesCount: contract.copiesCount,
    marketStatus: contract.marketStatus,
    valueSummary: contract.valueSummary,
    images,
    primaryImageUrl: primaryImageUrl || undefined,
    storageReference: contract.StorageReference || undefined,
    inventoryImages: contract.InventoryImages,
    inventoryPrimaryImageUrl: contract.InventoryPrimaryImageUrl || undefined,
  };
}

export function mapInventoryItemContractToDisplay(contract: UserItemResponse): DisplayItem {
  const itemName = contract.Item?.Name;
  const displayName = contract.Nickname || itemName || 'Item';
  const images = contract.InventoryImages
    ?.map((entry) => String(entry?.url || '').trim())
    .filter(Boolean);
  const primaryImageUrl =
    contract.InventoryPrimaryImageUrl ||
    images?.[0] ||
    contract.Item?.ImageUrl;

  return {
    id: contract.Id,
    userId: contract.UserId,
    itemId: contract.ItemId,
    userCollectionId: contract.UserCollectionId || undefined,
    status: contract.Status,
    condition: contract.Condition,
    acquisitionType: contract.AcquisitionType,
    quantity: contract.Quantity,
    pricePaid: contract.PricePaid,
    currency: contract.Currency || undefined,
    currentEstimatedValue: contract.CurrentEstimatedValue,
    location: contract.Location || undefined,
    nickname: contract.Nickname || undefined,
    notes: contract.Notes || undefined,
    specialCharacteristics: contract.SpecialCharacteristics || undefined,
    createdAt: new Date(contract.CreatedAt),
    updatedAt: new Date(contract.UpdatedAt),
    item: contract.Item
      ? {
          id: contract.Item.Id,
          number: contract.Item.Number,
          name: contract.Item.Name,
          imageUrl: contract.Item.ImageUrl || undefined,
          description: contract.Item.Description || undefined,
          rarity: contract.Item.Rarity || undefined,
          collectionId: contract.Item.CollectionId,
          collection: contract.Item.Collection
            ? {
                id: contract.Item.Collection.Id,
                name: contract.Item.Collection.Name,
                slug: contract.Item.Collection.Slug || undefined,
                publisherName: contract.Item.Collection.PublisherName || undefined,
                collectionTagName:
                  contract.Item.Collection.CollectionTagName ||
                  contract.Item.Collection.CollectionTag?.Name ||
                  undefined,
                tagName:
                  contract.Item.Collection.TagName ||
                  contract.Item.Collection.CollectionTag?.Name ||
                  undefined,
                collectionTag: contract.Item.Collection.CollectionTag
                  ? {
                      name: contract.Item.Collection.CollectionTag.Name || undefined,
                    }
                  : undefined,
              }
            : undefined,
        }
      : undefined,
    number: contract.Item?.Number,
    name: itemName || undefined,
    imageUrl: primaryImageUrl || undefined,
    rarity: contract.Item?.Rarity || undefined,
    collectionName:
      contract.Item?.CollectionName ||
      contract.Item?.Collection?.Name ||
      undefined,
    publisherName:
      contract.Item?.PublisherName ||
      contract.Item?.Collection?.PublisherName ||
      undefined,
    collectionTagName:
      contract.Item?.Collection?.CollectionTagName ||
      contract.Item?.Collection?.CollectionTag?.Name ||
      undefined,
    tagName:
      contract.Item?.Collection?.TagName ||
      contract.Item?.Collection?.CollectionTag?.Name ||
      undefined,
    displayName,
    isEditable: contract.Status !== 'Trading',
    isNew: contract.Status === 'New',
    isWishlisted: contract.Status === 'InWishlist',
    images,
    primaryImageUrl: primaryImageUrl || undefined,
    storageReference: contract.StorageReference || undefined,
    inventoryImages: contract.InventoryImages,
    inventoryPrimaryImageUrl: contract.InventoryPrimaryImageUrl || undefined,
  };
}

function buildCreateCollectionRequest(data: {
  collectionId: string;
  status?: string;
  acquisitionType?: string;
  condition?: string;
}): CreateUserCollectionRequest {
  return {
    CollectionId: data.collectionId,
    ...(data.status ? { Status: data.status } : {}),
    ...(data.acquisitionType ? { AcquisitionType: data.acquisitionType } : {}),
    ...(data.condition ? { Condition: data.condition } : {}),
  };
}

function buildCreateItemRequest(data: {
  itemId: string;
  userCollectionId?: string;
  condition?: string;
  status?: string;
  acquisitionType?: string;
}): CreateUserItemRequest {
  return {
    ItemId: data.itemId,
    ...(data.userCollectionId ? { UserCollectionId: data.userCollectionId } : {}),
    ...(data.condition ? { Condition: data.condition } : {}),
    ...(data.status ? { Status: data.status } : {}),
    ...(data.acquisitionType ? { AcquisitionType: data.acquisitionType } : {}),
  };
}

function buildInventoryImages(images: unknown):
  | Array<{ url: string; isPrimary?: boolean; altText?: string; sortOrder?: number; visibility?: string; source?: string }>
  | undefined {
  if (!Array.isArray(images)) return undefined;
  return images
    .map((entry, index) => {
      const rawUrl = imageUrlFromUnknown(entry);
      const url = String(rawUrl || '').trim();
      if (!url) return null;
      return {
        url,
        isPrimary: index === 0,
      };
    })
    .filter(Boolean) as Array<{ url: string; isPrimary?: boolean; altText?: string; sortOrder?: number; visibility?: string; source?: string }>;
}

function buildUpdateCollectionRequest(data: InventoryCollectionUpdateInput): UpdateUserCollectionRequest {
  const inventoryImagesSource = data.InventoryImages || data.inventoryImages;
  const inventoryImages: InventoryImageRequestList | undefined =
    Array.isArray(inventoryImagesSource)
      ? (inventoryImagesSource as InventoryImageRequestList)
      : buildInventoryImages(data.images);
  const storageReference = data.StorageReference ?? data.storageReference;
  const inventoryPrimaryImageUrl =
    data.InventoryPrimaryImageUrl ||
    data.inventoryPrimaryImageUrl ||
    data.primaryImageUrl;

  return {
    ...(data.Status !== undefined || data.status !== undefined
      ? { Status: data.Status ?? data.status }
      : {}),
    ...(data.AcquisitionType !== undefined || data.acquisitionType !== undefined
      ? { AcquisitionType: data.AcquisitionType ?? data.acquisitionType }
      : {}),
    ...(data.Condition !== undefined || data.condition !== undefined
      ? { Condition: data.Condition ?? data.condition }
      : {}),
    ...(data.PricePaid !== undefined || data.pricePaid !== undefined
      ? { PricePaid: data.PricePaid ?? data.pricePaid }
      : {}),
    ...(data.Currency !== undefined || data.currency !== undefined
      ? { Currency: data.Currency ?? data.currency }
      : {}),
    ...(data.CurrentEstimatedValue !== undefined || data.currentEstimatedValue !== undefined
      ? { CurrentEstimatedValue: data.CurrentEstimatedValue ?? data.currentEstimatedValue }
      : {}),
    ...(data.Location !== undefined || data.location !== undefined
      ? { Location: data.Location ?? data.location }
      : {}),
    ...(storageReference !== undefined
      ? { StorageReference: String(storageReference || '') }
      : {}),
    ...(inventoryPrimaryImageUrl !== undefined
      ? { InventoryPrimaryImageUrl: inventoryPrimaryImageUrl }
      : {}),
    ...(inventoryImages ? { InventoryImages: inventoryImages } : {}),
    ...(data.Nickname !== undefined || data.nickname !== undefined
      ? { Nickname: data.Nickname ?? data.nickname }
      : {}),
    ...(data.Notes !== undefined || data.notes !== undefined
      ? { Notes: data.Notes ?? data.notes }
      : {}),
    ...(data.SpecialCharacteristics !== undefined || data.specialCharacteristics !== undefined
      ? { SpecialCharacteristics: data.SpecialCharacteristics ?? data.specialCharacteristics }
      : {}),
  };
}

function buildUpdateItemRequest(data: InventoryItemUpdateInput): UpdateUserItemRequest {
  const inventoryImagesSource = data.InventoryImages || data.inventoryImages;
  const inventoryImages: InventoryImageRequestList | undefined =
    Array.isArray(inventoryImagesSource)
      ? (inventoryImagesSource as InventoryImageRequestList)
      : buildInventoryImages(data.images);
  const storageReference = data.StorageReference ?? data.storageReference;
  const inventoryPrimaryImageUrl =
    data.InventoryPrimaryImageUrl ||
    data.inventoryPrimaryImageUrl ||
    data.primaryImageUrl;

  return {
    ...(data.Status !== undefined || data.status !== undefined
      ? { Status: data.Status ?? data.status }
      : {}),
    ...(data.AcquisitionType !== undefined || data.acquisitionType !== undefined
      ? { AcquisitionType: data.AcquisitionType ?? data.acquisitionType }
      : {}),
    ...(data.Condition !== undefined || data.condition !== undefined
      ? { Condition: data.Condition ?? data.condition }
      : {}),
    ...(data.Quantity !== undefined || data.quantity !== undefined
      ? { Quantity: data.Quantity ?? data.quantity }
      : {}),
    ...(data.PricePaid !== undefined || data.pricePaid !== undefined
      ? { PricePaid: data.PricePaid ?? data.pricePaid }
      : {}),
    ...(data.Currency !== undefined || data.currency !== undefined
      ? { Currency: data.Currency ?? data.currency }
      : {}),
    ...(data.CurrentEstimatedValue !== undefined || data.currentEstimatedValue !== undefined
      ? { CurrentEstimatedValue: data.CurrentEstimatedValue ?? data.currentEstimatedValue }
      : {}),
    ...(data.Location !== undefined || data.location !== undefined
      ? { Location: data.Location ?? data.location }
      : {}),
    ...(storageReference !== undefined
      ? { StorageReference: String(storageReference || '') }
      : {}),
    ...(inventoryPrimaryImageUrl !== undefined
      ? { InventoryPrimaryImageUrl: inventoryPrimaryImageUrl }
      : {}),
    ...(inventoryImages ? { InventoryImages: inventoryImages } : {}),
    ...(data.Nickname !== undefined || data.nickname !== undefined
      ? { Nickname: data.Nickname ?? data.nickname }
      : {}),
    ...(data.Notes !== undefined || data.notes !== undefined
      ? { Notes: data.Notes ?? data.notes }
      : {}),
    ...(data.SpecialCharacteristics !== undefined || data.specialCharacteristics !== undefined
      ? { SpecialCharacteristics: data.SpecialCharacteristics ?? data.specialCharacteristics }
      : {}),
  };
}

export const inventoryApi = {
  async getMyCollections(userId?: string, page = 1, limit = 24): Promise<DisplayCollection[]> {
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    void userId;
    const raw = await httpClient.get<unknown>(`${base()}/user-collections?${params.toString()}`);
    return parseCollectionList(raw).map(mapInventoryCollectionContractToDisplay);
  },

  async getUserCollectionById(id: string): Promise<DisplayCollection> {
    const raw = await httpClient.get<unknown>(`${base()}/user-collections/${id}`);
    const parsed = parseCollection(raw);
    if (!parsed) throw new Error(`Collection ${id} failed validation`);
    return mapInventoryCollectionContractToDisplay(parsed);
  },

  async getUserCollectionCopies(userId: string | undefined, collectionId: string): Promise<UserCollectionResponse[]> {
    void userId;
    const params = new URLSearchParams({ collectionId });
    const raw = await httpClient.get<unknown>(`${base()}/user-collections?${params.toString()}`);
    return parseCollectionList(raw);
  },

  async addCollectionToInventory(data: {
    userId?: string;
    collectionId: string;
    status?: string;
    acquisitionType?: string;
    condition?: string;
  }, options?: { lite?: boolean }): Promise<DisplayCollection> {
    void data.userId;
    const request = buildCreateCollectionRequest({
      collectionId: data.collectionId,
      status: data.status,
      acquisitionType: data.acquisitionType,
      condition: data.condition,
    });

    const endpoint = options?.lite ? `${base()}/user-collections?lite=1` : `${base()}/user-collections`;
    const raw = await httpClient.post<unknown>(endpoint, request);
    const parsed = parseCollection(raw);
    if (!parsed) throw new Error('addCollectionToInventory response failed validation');
    return mapInventoryCollectionContractToDisplay(parsed);
  },

  async getMyItems(
    userId?: string,
    page = 1,
    limit = 24,
    options?: { userCollectionId?: string; collectionId?: string },
  ): Promise<DisplayItem[]> {
    void userId;
    const params = new URLSearchParams({
      page: String(page),
      limit: String(limit),
    });
    if (options?.userCollectionId) params.set('userCollectionId', options.userCollectionId);
    if (options?.collectionId) params.set('collectionId', options.collectionId);

    const raw = await httpClient.get<unknown>(`${base()}/user-items?${params.toString()}`);
    return parseItemList(raw).map(mapInventoryItemContractToDisplay);
  },

  async getCollectionItemsWithUserData(
    userId: string | undefined,
    collectionId: string,
    userCollectionId?: string,
  ): Promise<CollectionItemsWithUserDataResponse> {
    void userId;
    const params = new URLSearchParams({ collectionId });
    if (userCollectionId) params.set('userCollectionId', userCollectionId);

    const raw = await httpClient.get<unknown>(`${base()}/user-items/collection/${collectionId}?${params.toString()}`);
    const parsed = parseCollectionItemsWithUserData(raw);
    if (!parsed) throw new Error('getCollectionItemsWithUserData response failed validation');
    return parsed;
  },

  async addItemToInventory(data: {
    userId?: string;
    itemId: string;
    userCollectionId?: string;
    condition?: string;
    status?: string;
    acquisitionType?: string;
  }, options?: { lite?: boolean }): Promise<DisplayItem> {
    void data.userId;
    const request = buildCreateItemRequest({
      itemId: data.itemId,
      userCollectionId: data.userCollectionId,
      condition: data.condition,
      status: data.status,
      acquisitionType: data.acquisitionType,
    });

    const endpoint = options?.lite ? `${base()}/user-items?lite=1` : `${base()}/user-items`;
    const raw = await httpClient.post<unknown>(endpoint, request);
    const parsed = parseItem(raw);
    if (!parsed) throw new Error('addItemToInventory response failed validation');
    return mapInventoryItemContractToDisplay(parsed);
  },

  /**
   * Bulk-add multiple inventory copies in a single request.
   * Use this from debounced UI flows (e.g. rapid checklist tapping) to avoid
   * hammering the backend with N sequential POSTs.
   */
  async addItemsToInventoryBatch(entries: Array<{
    itemId: string;
    userCollectionId?: string;
    count?: number;
    status?: string;
    condition?: string;
    acquisitionType?: string;
  }>): Promise<{ created: number; copiesByItemId: Record<string, number> }> {
    if (!Array.isArray(entries) || entries.length === 0) {
      return { created: 0, copiesByItemId: {} };
    }
    const payload = {
      Entries: entries.map((e) => ({
        ItemId: e.itemId,
        UserCollectionId: e.userCollectionId,
        Count: e.count,
        Status: e.status,
        Condition: e.condition,
        AcquisitionType: e.acquisitionType,
      })),
    };
    const raw = await httpClient.post<{ Created?: number; CopiesByItemId?: Record<string, number> }>(
      `${base()}/user-items/batch`,
      payload,
    );
    return {
      created: Number(raw?.Created || 0),
      copiesByItemId: raw?.CopiesByItemId || {},
    };
  },

  async updateInventoryItem(
    itemId: string,
    data: InventoryItemUpdateInput,
  ): Promise<DisplayItem> {
    const request = buildUpdateItemRequest(data);
    const raw = await httpClient.patch<unknown>(`${base()}/user-items/${itemId}`, request);
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`updateInventoryItem ${itemId} response failed validation`);
    return mapInventoryItemContractToDisplay(parsed);
  },

  async updateUserCollection(
    collectionId: string,
    data: InventoryCollectionUpdateInput,
  ): Promise<DisplayCollection> {
    const request = buildUpdateCollectionRequest(data);
    const raw = await httpClient.patch<unknown>(`${base()}/user-collections/${collectionId}`, request);
    const parsed = parseCollection(raw);
    if (!parsed) throw new Error(`updateUserCollection ${collectionId} response failed validation`);
    return mapInventoryCollectionContractToDisplay(parsed);
  },

  async removeUserCollection(id: string): Promise<void> {
    await httpClient.delete(`${base()}/user-collections/${id}`);
  },

  async removeItemFromInventory(itemId: string): Promise<void> {
    await httpClient.delete(`${base()}/user-items/${itemId}`);
  },

  async addItemVersionToInventory(data: {
    userId?: string;
    userItemId: string;
    itemVersionId: string;
  }): Promise<DisplayItem> {
    void data.userId;
    const request = {
      UserItemId: data.userItemId,
      ItemVersionId: data.itemVersionId,
    };
    const raw = await httpClient.post<unknown>(`${base()}/user-item-versions`, request);
    const parsed = parseItem(raw);
    if (!parsed) throw new Error('addItemVersionToInventory response failed validation');
    return mapInventoryItemContractToDisplay(parsed);
  },

  async getUserItemVersions(userItemId: string): Promise<DisplayItem[]> {
    const raw = await httpClient.get<unknown>(`${base()}/user-item-versions?userItemId=${userItemId}`);
    return parseItemList(raw).map(mapInventoryItemContractToDisplay);
  },

  async updateUserItemVersion(
    id: string,
    data: InventoryItemUpdateInput,
  ): Promise<DisplayItem> {
    const request = buildUpdateItemRequest(data);
    const raw = await httpClient.patch<unknown>(`${base()}/user-item-versions/${id}`, request);
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`updateUserItemVersion ${id} response failed validation`);
    return mapInventoryItemContractToDisplay(parsed);
  },

  async removeUserItemVersion(id: string): Promise<void> {
    await httpClient.delete(`${base()}/user-item-versions/${id}`);
  },
};
