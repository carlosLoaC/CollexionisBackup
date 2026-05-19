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
  Partial<UpdateUserCollectionRequest>;

type InventoryItemUpdateInput = Partial<DisplayItem> &
  Partial<UpdateUserItemRequest>;

type InventoryImageRequestList = Array<{
      url: string;
      isPrimary?: boolean;
      altText?: string;
      sortOrder?: number;
      visibility?: string;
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
          collectionTypeName: (contract.Collection as any).CollectionTypeName || undefined,
          containerType: (contract.Collection as any).ContainerType || undefined,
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
          marketPriceMin: contract.Collection.MarketPriceMin ?? undefined,
          marketPriceMax: contract.Collection.MarketPriceMax ?? undefined,
          marketPriceAvg: contract.Collection.MarketPriceAvg ?? undefined,
          marketPriceMedian: contract.Collection.MarketPriceMedian ?? undefined,
          marketPriceCurrency: contract.Collection.MarketPriceCurrency || undefined,
          marketPriceCount: contract.Collection.MarketPriceCount ?? undefined,
          marketStatsUpdatedAt: contract.Collection.MarketStatsUpdatedAt || undefined,
          lastTransactionAt: contract.Collection.LastTransactionAt || undefined,
          lastTransactionPrice: contract.Collection.LastTransactionPrice ?? undefined,
          lastTransactionCurrency: contract.Collection.LastTransactionCurrency || undefined,
        }
      : undefined,
    displayName,
    isEditable: contract.Status !== 'Trading',
    completionPercentage: contract.CompletionPercentage,
    ownedItemsCount: contract.OwnedItemsCount,
    missingItemsCount: contract.MissingItemsCount,
    totalItemsCount: contract.TotalItemsCount,
    copiesCount: contract.CopiesCount,
    marketStatus: contract.MarketStatus
      ? {
          exchange: contract.MarketStatus.Exchange,
          sale: contract.MarketStatus.Sale,
          auction: contract.MarketStatus.Auction,
          salePrice: contract.MarketStatus.SalePrice,
          auctionMinimum: contract.MarketStatus.AuctionMinimum,
        }
      : undefined,
    valueSummary: contract.ValueSummary
      ? {
          totalPricePaid: contract.ValueSummary.TotalPricePaid,
          totalEstimatedValue: contract.ValueSummary.TotalEstimatedValue,
          appraisedItemsCount: contract.ValueSummary.AppraisedItemsCount,
          unappraisedItemsCount: contract.ValueSummary.UnappraisedItemsCount,
          bundledItemsCount: contract.ValueSummary.BundledItemsCount,
          unevaluatedBundledItemsCount: contract.ValueSummary.UnevaluatedBundledItemsCount,
          canDistribute: contract.ValueSummary.CanDistribute,
        }
      : undefined,
    images,
    primaryImageUrl: primaryImageUrl || undefined,
    storageReference: contract.StorageReference || undefined,
    inventoryImages: contract.InventoryImages,
    inventoryPrimaryImageUrl: contract.InventoryPrimaryImageUrl || undefined,
  };
}

export function mapInventoryItemContractToDisplay(contract: UserItemResponse): DisplayItem {
  const itemName = contract.Item?.Name;
  const resolvedYear =
    contract.Item?.Year ??
    contract.Item?.Collection?.Year ??
    undefined;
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
    itemVersionId: contract.ItemVersionId || undefined,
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
          number: contract.Item.Number ?? undefined,
          year: contract.Item.Year ?? undefined,
          name: contract.Item.Name,
          imageUrl: contract.Item.ImageUrl || undefined,
          description: contract.Item.Description || undefined,
          rarity: contract.Item.Rarity || undefined,
          marketPriceMin: contract.Item.MarketPriceMin ?? undefined,
          marketPriceMax: contract.Item.MarketPriceMax ?? undefined,
          marketPriceAvg: contract.Item.MarketPriceAvg ?? undefined,
          marketPriceMedian: contract.Item.MarketPriceMedian ?? undefined,
          marketPriceCurrency: contract.Item.MarketPriceCurrency || undefined,
          marketPriceCount: contract.Item.MarketPriceCount ?? undefined,
          lastTransactionPrice: contract.Item.LastTransactionPrice ?? undefined,
          lastTransactionAt: contract.Item.LastTransactionAt || undefined,
          lastTransactionCurrency: contract.Item.LastTransactionCurrency || undefined,
          totalOwners: contract.Item.TotalOwners ?? undefined,
          totalListings: contract.Item.TotalListings ?? undefined,
          totalCopiesReported: contract.Item.TotalCopiesReported ?? undefined,
          listingsForSaleCount: contract.Item.ListingsForSaleCount ?? undefined,
          listingsForTradeCount: contract.Item.ListingsForTradeCount ?? undefined,
          listingsForAuctionCount: contract.Item.ListingsForAuctionCount ?? undefined,
          wishlistCount: contract.Item.WishlistCount ?? undefined,
          advisorTrackedCount: contract.Item.AdvisorTrackedCount ?? undefined,
          listingsCreatedCount: contract.Item.ListingsCreatedCount ?? undefined,
          listingsRemovedCount: contract.Item.ListingsRemovedCount ?? undefined,
          closedListingsCount: contract.Item.ClosedListingsCount ?? undefined,
          totalListingDurationSeconds: contract.Item.TotalListingDurationSeconds ?? undefined,
          firstListingAt: contract.Item.FirstListingAt || undefined,
          lastListingAt: contract.Item.LastListingAt || undefined,
          firstDelistAt: contract.Item.FirstDelistAt || undefined,
          lastDelistAt: contract.Item.LastDelistAt || undefined,
          salePrice: contract.Item.SalePrice ?? undefined,
          auctionMinimum: contract.Item.AuctionMinimum ?? undefined,
          totalTransactionsCount: contract.Item.TotalTransactionsCount ?? undefined,
          totalVolumeTraded: contract.Item.TotalVolumeTraded ?? undefined,
          firstTransactionAt: contract.Item.FirstTransactionAt || undefined,
          rarityScore: contract.Item.RarityScore ?? undefined,
          collectionId: contract.Item.CollectionId,
          collection: contract.Item.Collection
            ? {
                id: contract.Item.Collection.Id,
                name: contract.Item.Collection.Name,
                slug: contract.Item.Collection.Slug || undefined,
            year: contract.Item.Collection.Year ?? undefined,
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
    number: contract.Item?.Number ?? undefined,
    name: itemName || undefined,
    imageUrl: primaryImageUrl || undefined,
    year: resolvedYear,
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
  currency?: string;
}): CreateUserCollectionRequest {
  const currency = String(data.currency || '').trim().toUpperCase();
  return {
    CollectionId: data.collectionId,
    ...(data.status ? { Status: data.status } : {}),
    ...(data.acquisitionType ? { AcquisitionType: data.acquisitionType } : {}),
    ...(data.condition ? { Condition: data.condition } : {}),
    ...(currency.length === 3 ? { Currency: currency } : {}),
  };
}

function buildCreateItemRequest(data: {
  itemId: string;
  itemVersionId?: string;
  userCollectionId?: string;
  condition?: string;
  status?: string;
  acquisitionType?: string;
  currency?: string;
}): CreateUserItemRequest {
  const currency = String(data.currency || '').trim().toUpperCase();
  return {
    ItemId: data.itemId,
    ...(data.itemVersionId ? { ItemVersionId: data.itemVersionId } : {}),
    ...(data.userCollectionId ? { UserCollectionId: data.userCollectionId } : {}),
    ...(data.condition ? { Condition: data.condition } : {}),
    ...(data.status ? { Status: data.status } : {}),
    ...(data.acquisitionType ? { AcquisitionType: data.acquisitionType } : {}),
    ...(currency.length === 3 ? { Currency: currency } : {}),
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
  const inventoryImagesSource = data.InventoryImages;
  const inventoryImages: InventoryImageRequestList | undefined =
    Array.isArray(inventoryImagesSource)
      ? (inventoryImagesSource as InventoryImageRequestList)
      : buildInventoryImages(data.images);
  const storageReference = data.StorageReference;
  const inventoryPrimaryImageUrl = data.InventoryPrimaryImageUrl;

  return {
    ...(data.Status !== undefined
      ? { Status: data.Status }
      : {}),
    ...(data.AcquisitionType !== undefined
      ? { AcquisitionType: data.AcquisitionType }
      : {}),
    ...(data.Condition !== undefined
      ? { Condition: data.Condition }
      : {}),
    ...(data.PricePaid !== undefined
      ? { PricePaid: data.PricePaid }
      : {}),
    ...(data.Currency !== undefined
      ? { Currency: data.Currency }
      : {}),
    ...(data.CurrentEstimatedValue !== undefined
      ? { CurrentEstimatedValue: data.CurrentEstimatedValue }
      : {}),
    ...(data.Location !== undefined
      ? { Location: data.Location }
      : {}),
    ...(storageReference !== undefined
      ? { StorageReference: String(storageReference || '') }
      : {}),
    ...(inventoryPrimaryImageUrl !== undefined
      ? { InventoryPrimaryImageUrl: inventoryPrimaryImageUrl }
      : {}),
    ...(inventoryImages ? { InventoryImages: inventoryImages } : {}),
    ...(data.Nickname !== undefined
      ? { Nickname: data.Nickname }
      : {}),
    ...(data.Notes !== undefined
      ? { Notes: data.Notes }
      : {}),
    ...(data.SpecialCharacteristics !== undefined
      ? { SpecialCharacteristics: data.SpecialCharacteristics }
      : {}),
  };
}

function buildUpdateItemRequest(data: InventoryItemUpdateInput): UpdateUserItemRequest {
  const inventoryImagesSource = data.InventoryImages;
  const inventoryImages: InventoryImageRequestList | undefined =
    Array.isArray(inventoryImagesSource)
      ? (inventoryImagesSource as InventoryImageRequestList)
      : buildInventoryImages(data.images);
  const storageReference = data.StorageReference;
  const inventoryPrimaryImageUrl = data.InventoryPrimaryImageUrl;

  return {
    ...(data.Status !== undefined
      ? { Status: data.Status }
      : {}),
    ...(data.AcquisitionType !== undefined
      ? { AcquisitionType: data.AcquisitionType }
      : {}),
    ...(data.Condition !== undefined
      ? { Condition: data.Condition }
      : {}),
    ...(data.Quantity !== undefined
      ? { Quantity: data.Quantity }
      : {}),
    ...(data.ItemVersionId !== undefined
      ? { ItemVersionId: data.ItemVersionId ?? null }
      : {}),
    ...(data.PricePaid !== undefined
      ? { PricePaid: data.PricePaid }
      : {}),
    ...(data.Currency !== undefined
      ? { Currency: data.Currency }
      : {}),
    ...(data.CurrentEstimatedValue !== undefined
      ? { CurrentEstimatedValue: data.CurrentEstimatedValue }
      : {}),
    ...(data.Location !== undefined
      ? { Location: data.Location }
      : {}),
    ...(storageReference !== undefined
      ? { StorageReference: String(storageReference || '') }
      : {}),
    ...(inventoryPrimaryImageUrl !== undefined
      ? { InventoryPrimaryImageUrl: inventoryPrimaryImageUrl }
      : {}),
    ...(inventoryImages ? { InventoryImages: inventoryImages } : {}),
    ...(data.Nickname !== undefined
      ? { Nickname: data.Nickname }
      : {}),
    ...(data.Notes !== undefined
      ? { Notes: data.Notes }
      : {}),
    ...(data.SpecialCharacteristics !== undefined
      ? { SpecialCharacteristics: data.SpecialCharacteristics }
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
    currency?: string;
  }, options?: { lite?: boolean }): Promise<DisplayCollection> {
    void data.userId;
    const request = buildCreateCollectionRequest({
      collectionId: data.collectionId,
      status: data.status,
      acquisitionType: data.acquisitionType,
      condition: data.condition,
      currency: data.currency,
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
    const params = new URLSearchParams();
    if (userCollectionId) params.set('userCollectionId', userCollectionId);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    const raw = await httpClient.get<unknown>(`${base()}/user-items/collection/${collectionId}${suffix}`);
    const parsed = parseCollectionItemsWithUserData(raw);
    if (!parsed) throw new Error('getCollectionItemsWithUserData response failed validation');
    return parsed;
  },

  async addItemToInventory(data: {
    userId?: string;
    itemId: string;
    itemVersionId?: string;
    userCollectionId?: string;
    condition?: string;
    status?: string;
    acquisitionType?: string;
    currency?: string;
  }, options?: { lite?: boolean }): Promise<DisplayItem> {
    void data.userId;
    const request = buildCreateItemRequest({
      itemId: data.itemId,
      itemVersionId: data.itemVersionId,
      userCollectionId: data.userCollectionId,
      condition: data.condition,
      status: data.status,
      acquisitionType: data.acquisitionType,
      currency: data.currency,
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
    itemVersionId?: string;
    userCollectionId?: string;
    count?: number;
    status?: string;
    condition?: string;
    acquisitionType?: string;
    currency?: string;
  }>): Promise<{ created: number; copiesByItemId: Record<string, number> }> {
    if (!Array.isArray(entries) || entries.length === 0) {
      return { created: 0, copiesByItemId: {} };
    }
    const payload = {
      Entries: entries.map((e) => {
        const cur = String(e.currency || '').trim().toUpperCase();
        return {
          ItemId: e.itemId,
          ItemVersionId: e.itemVersionId,
          UserCollectionId: e.userCollectionId,
          Count: e.count,
          Status: e.status,
          Condition: e.condition,
          AcquisitionType: e.acquisitionType,
          ...(cur.length === 3 ? { Currency: cur } : {}),
        };
      }),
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

  /**
   * Distributes the collection's bundle PricePaid across items that have
   * AcquisitionType=BundledWithCollection using rarity-weighted allocation.
   * Pass force=true to redistribute ALL bundled items (resets existing prices).
   */
  async distributeBundlePricePaid(
    userCollectionId: string,
    force = false,
  ): Promise<{ distributed: number; skipped: number; totalAssigned: number }> {
    const raw = await httpClient.post<unknown>(
      `${base()}/user-collections/${userCollectionId}/distribute-bundle-price`,
      { force },
    );
    return raw as { distributed: number; skipped: number; totalAssigned: number };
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
    const raw = await httpClient.patch<unknown>(`${base()}/user-items/${data.userItemId}`, {
      ItemVersionId: data.itemVersionId,
    });
    const parsed = parseItem(raw);
    if (!parsed) throw new Error('addItemVersionToInventory response failed validation');
    return mapInventoryItemContractToDisplay(parsed);
  },

  /**
   * Assigns or clears the catalog ItemVersion classification of a UserItem.
   * Pass `null` to unclassify.
   */
  async assignUserItemVersion(userItemId: string, itemVersionId: string | null): Promise<DisplayItem> {
    const raw = await httpClient.patch<unknown>(`${base()}/user-items/${userItemId}`, {
      ItemVersionId: itemVersionId ?? null,
    });
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`assignUserItemVersion ${userItemId} response failed validation`);
    return mapInventoryItemContractToDisplay(parsed);
  },

  /**
   * Returns all UserItem copies the current user owns for a given catalog Item,
   * including the optional ItemVersionId classification.
   */
  async getUserItemsForItem(itemId: string): Promise<DisplayItem[]> {
    const params = new URLSearchParams({ itemId, page: '1', limit: '200' });
    const raw = await httpClient.get<unknown>(`${base()}/user-items?${params.toString()}`);
    return parseItemList(raw).map(mapInventoryItemContractToDisplay);
  },

  /** @deprecated Use `getUserItemsForItem` and inspect `itemVersionId` per copy. */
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

  // ---------------------------------------------------------------------
  // Movements / gifts / per-item appraisal (Phase 2 backend)
  // ---------------------------------------------------------------------

  async moveDuplicates(
    sourceUserCollectionId: string,
    targetUserCollectionId: string,
  ): Promise<{ movedCount: number; sourceUserCollectionId: string; targetUserCollectionId: string }> {
    return httpClient.post(
      `${base()}/user-collections/${sourceUserCollectionId}/move-duplicates`,
      { targetUserCollectionId },
    );
  },

  async moveUserItem(userItemId: string, targetUserCollectionId: string): Promise<DisplayItem> {
    const raw = await httpClient.post<unknown>(
      `${base()}/user-items/${userItemId}/move`,
      { targetUserCollectionId },
    );
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`moveUserItem ${userItemId} response failed validation`);
    return mapInventoryItemContractToDisplay(parsed);
  },

  async giftUserItem(
    userItemId: string,
    recipientActorId: string,
  ): Promise<{ ok: true; recipientActorId: string; targetUserCollectionId: string }> {
    return httpClient.post(`${base()}/user-items/${userItemId}/gift`, { recipientActorId });
  },

  async giftUserCollection(
    userCollectionId: string,
    recipientActorId: string,
  ): Promise<{ ok: true; recipientActorId: string; targetUserCollectionId: string }> {
    return httpClient.post(`${base()}/user-collections/${userCollectionId}/gift`, { recipientActorId });
  },

  async setUserItemPurchasePrice(
    userItemId: string,
    price: number | null,
    currency?: string,
  ): Promise<DisplayItem> {
    const raw = await httpClient.patch<unknown>(
      `${base()}/user-items/${userItemId}/purchase-price`,
      { price, ...(currency ? { currency } : {}) },
    );
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`setUserItemPurchasePrice ${userItemId} response failed validation`);
    return mapInventoryItemContractToDisplay(parsed);
  },
};
