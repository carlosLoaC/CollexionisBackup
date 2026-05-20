/**
 * API Cliente para Inventory Service
 *
 * ARCHITECTURE: Contract-first, PascalCase end-to-end.
 * - Contracts define backend shapes (PascalCase)
 * - API boundary validates with Zod parsers
 * - NO normalizers, NO mappers, NO case-renaming
 * - Consumers (mobile/web) receive `UserCollectionResponse` /
 *   `UserItemResponse` directly and access fields in PascalCase.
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

type InventoryImageRequestList = Array<{
      url: string;
      isPrimary?: boolean;
      altText?: string;
      sortOrder?: number;
      visibility?: string;
    }>;

/**
 * Update inputs accept the raw contract update shape directly (PascalCase).
 * Optional `Images` (string[]) is sugar that gets folded into `InventoryImages`
 * when `InventoryImages` itself is not provided.
 */
export type InventoryCollectionUpdateInput = Partial<UpdateUserCollectionRequest> & {
  Images?: string[];
};

export type InventoryItemUpdateInput = Partial<UpdateUserItemRequest> & {
  Images?: string[];
};

const base = () => getApiBase('inventory', 'inventory');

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

function imagesFromStrings(images: string[] | undefined): InventoryImageRequestList | undefined {
  if (!Array.isArray(images)) return undefined;
  const list = images
    .map((entry, index) => {
      const url = String(entry || '').trim();
      if (!url) return null;
      return { url, isPrimary: index === 0 };
    })
    .filter(Boolean) as InventoryImageRequestList;
  return list.length ? list : undefined;
}

function buildUpdateCollectionRequest(data: InventoryCollectionUpdateInput): UpdateUserCollectionRequest {
  const inventoryImages: InventoryImageRequestList | undefined = Array.isArray(data.InventoryImages)
    ? (data.InventoryImages as InventoryImageRequestList)
    : imagesFromStrings(data.Images);

  const out: UpdateUserCollectionRequest = {};
  if (data.Status !== undefined) out.Status = data.Status;
  if (data.AcquisitionType !== undefined) out.AcquisitionType = data.AcquisitionType;
  if (data.Condition !== undefined) out.Condition = data.Condition;
  if (data.PricePaid !== undefined) out.PricePaid = data.PricePaid;
  if (data.Currency !== undefined) out.Currency = data.Currency;
  if (data.CurrentEstimatedValue !== undefined) out.CurrentEstimatedValue = data.CurrentEstimatedValue;
  if (data.Location !== undefined) out.Location = data.Location;
  if (data.StorageReference !== undefined) out.StorageReference = data.StorageReference;
  if (data.InventoryPrimaryImageUrl !== undefined) out.InventoryPrimaryImageUrl = data.InventoryPrimaryImageUrl;
  if (inventoryImages) out.InventoryImages = inventoryImages;
  if (data.Nickname !== undefined) out.Nickname = data.Nickname;
  if (data.Notes !== undefined) out.Notes = data.Notes;
  if (data.SpecialCharacteristics !== undefined) out.SpecialCharacteristics = data.SpecialCharacteristics;
  return out;
}

function buildUpdateItemRequest(data: InventoryItemUpdateInput): UpdateUserItemRequest {
  const inventoryImages: InventoryImageRequestList | undefined = Array.isArray(data.InventoryImages)
    ? (data.InventoryImages as InventoryImageRequestList)
    : imagesFromStrings(data.Images);

  const out: UpdateUserItemRequest = {};
  if (data.Status !== undefined) out.Status = data.Status;
  if (data.AcquisitionType !== undefined) out.AcquisitionType = data.AcquisitionType;
  if (data.Condition !== undefined) out.Condition = data.Condition;
  if (data.Quantity !== undefined) out.Quantity = data.Quantity;
  if (data.ItemVersionId !== undefined) out.ItemVersionId = data.ItemVersionId ?? null;
  if (data.UserCollectionId !== undefined) out.UserCollectionId = data.UserCollectionId ?? null;
  if (data.PricePaid !== undefined) out.PricePaid = data.PricePaid;
  if (data.Currency !== undefined) out.Currency = data.Currency;
  if (data.CurrentEstimatedValue !== undefined) out.CurrentEstimatedValue = data.CurrentEstimatedValue;
  if (data.Location !== undefined) out.Location = data.Location;
  if (data.StorageReference !== undefined) out.StorageReference = data.StorageReference;
  if (data.InventoryPrimaryImageUrl !== undefined) out.InventoryPrimaryImageUrl = data.InventoryPrimaryImageUrl;
  if (inventoryImages) out.InventoryImages = inventoryImages;
  if (data.Nickname !== undefined) out.Nickname = data.Nickname;
  if (data.Notes !== undefined) out.Notes = data.Notes;
  if (data.SpecialCharacteristics !== undefined) out.SpecialCharacteristics = data.SpecialCharacteristics;
  return out;
}

export const inventoryApi = {
  async getMyCollections(userId?: string, page = 1, limit = 24): Promise<UserCollectionResponse[]> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    void userId;
    const raw = await httpClient.get<unknown>(`${base()}/user-collections?${params.toString()}`);
    return parseCollectionList(raw);
  },

  async getUserCollectionById(id: string): Promise<UserCollectionResponse> {
    const raw = await httpClient.get<unknown>(`${base()}/user-collections/${id}`);
    const parsed = parseCollection(raw);
    if (!parsed) throw new Error(`Collection ${id} failed validation`);
    return parsed;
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
  }, options?: { lite?: boolean }): Promise<UserCollectionResponse> {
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
    return parsed;
  },

  async getMyItems(
    userId?: string,
    page = 1,
    limit = 24,
    options?: { userCollectionId?: string; collectionId?: string },
  ): Promise<UserItemResponse[]> {
    void userId;
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    if (options?.userCollectionId) params.set('userCollectionId', options.userCollectionId);
    if (options?.collectionId) params.set('collectionId', options.collectionId);

    const raw = await httpClient.get<unknown>(`${base()}/user-items?${params.toString()}`);
    return parseItemList(raw);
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
  }, options?: { lite?: boolean }): Promise<UserItemResponse> {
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
    return parsed;
  },

  /**
   * Bulk-add multiple inventory copies in a single request.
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
  }>): Promise<{ Created: number; CopiesByItemId: Record<string, number> }> {
    if (!Array.isArray(entries) || entries.length === 0) {
      return { Created: 0, CopiesByItemId: {} };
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
      Created: Number(raw?.Created || 0),
      CopiesByItemId: raw?.CopiesByItemId || {},
    };
  },

  async updateInventoryItem(
    itemId: string,
    data: InventoryItemUpdateInput,
  ): Promise<UserItemResponse> {
    const request = buildUpdateItemRequest(data);
    const raw = await httpClient.patch<unknown>(`${base()}/user-items/${itemId}`, request);
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`updateInventoryItem ${itemId} response failed validation`);
    return parsed;
  },

  async updateUserCollection(
    collectionId: string,
    data: InventoryCollectionUpdateInput,
  ): Promise<UserCollectionResponse> {
    const request = buildUpdateCollectionRequest(data);
    const raw = await httpClient.patch<unknown>(`${base()}/user-collections/${collectionId}`, request);
    const parsed = parseCollection(raw);
    if (!parsed) throw new Error(`updateUserCollection ${collectionId} response failed validation`);
    return parsed;
  },

  /**
   * Distributes the collection's bundle PricePaid across items that have
   * AcquisitionType=BundledWithCollection using rarity-weighted allocation.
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
  }): Promise<UserItemResponse> {
    void data.userId;
    const raw = await httpClient.patch<unknown>(`${base()}/user-items/${data.userItemId}`, {
      ItemVersionId: data.itemVersionId,
    });
    const parsed = parseItem(raw);
    if (!parsed) throw new Error('addItemVersionToInventory response failed validation');
    return parsed;
  },

  async assignUserItemVersion(userItemId: string, itemVersionId: string | null): Promise<UserItemResponse> {
    const raw = await httpClient.patch<unknown>(`${base()}/user-items/${userItemId}`, {
      ItemVersionId: itemVersionId ?? null,
    });
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`assignUserItemVersion ${userItemId} response failed validation`);
    return parsed;
  },

  async getUserItemsForItem(itemId: string): Promise<UserItemResponse[]> {
    const params = new URLSearchParams({ itemId, page: '1', limit: '200' });
    const raw = await httpClient.get<unknown>(`${base()}/user-items?${params.toString()}`);
    return parseItemList(raw);
  },

  /** @deprecated Use `getUserItemsForItem` and inspect `ItemVersionId` per copy. */
  async getUserItemVersions(userItemId: string): Promise<UserItemResponse[]> {
    const raw = await httpClient.get<unknown>(`${base()}/user-item-versions?userItemId=${userItemId}`);
    return parseItemList(raw);
  },

  async updateUserItemVersion(
    id: string,
    data: InventoryItemUpdateInput,
  ): Promise<UserItemResponse> {
    const request = buildUpdateItemRequest(data);
    const raw = await httpClient.patch<unknown>(`${base()}/user-item-versions/${id}`, request);
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`updateUserItemVersion ${id} response failed validation`);
    return parsed;
  },

  async removeUserItemVersion(id: string): Promise<void> {
    await httpClient.delete(`${base()}/user-item-versions/${id}`);
  },

  async moveDuplicates(
    sourceUserCollectionId: string,
    targetUserCollectionId: string,
  ): Promise<{ movedCount: number; sourceUserCollectionId: string; targetUserCollectionId: string }> {
    return httpClient.post(
      `${base()}/user-collections/${sourceUserCollectionId}/move-duplicates`,
      { targetUserCollectionId },
    );
  },

  async moveUserItem(userItemId: string, targetUserCollectionId: string): Promise<UserItemResponse> {
    const raw = await httpClient.post<unknown>(
      `${base()}/user-items/${userItemId}/move`,
      { targetUserCollectionId },
    );
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`moveUserItem ${userItemId} response failed validation`);
    return parsed;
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
  ): Promise<UserItemResponse> {
    const raw = await httpClient.patch<unknown>(
      `${base()}/user-items/${userItemId}/purchase-price`,
      { price, ...(currency ? { currency } : {}) },
    );
    const parsed = parseItem(raw);
    if (!parsed) throw new Error(`setUserItemPurchasePrice ${userItemId} response failed validation`);
    return parsed;
  },
};
