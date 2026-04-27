/**
 * Inventory API Contracts
 * These are the EXACT response shapes from the backend
 * All fields are PascalCase (database schema)
 */

import { z } from 'zod';

export interface UserCollectionResponse {
  Id: string;
  UserId: string;
  CollectionId: string;
  Status: string; // 'Active' | 'InWishlist' | 'ForSale' | etc
  AcquisitionType: string; // 'Purchase' | 'Trade' | 'Gift' | etc
  Condition: string; // 'Mint' | 'NearMint' | etc
  PricePaid?: number;
  Currency?: string | null;
  CurrentEstimatedValue?: number;
  Location?: string | null;
  StorageReference?: string | null;
  Nickname?: string | null;
  Notes?: string | null;
  SpecialCharacteristics?: string | null;
  CreatedAt: string; // ISO date
  UpdatedAt: string; // ISO date
  CreatedBy?: string | null;
  SourceTransactionId?: string | null;
  InventoryPrimaryImageUrl?: string | null;
  InventoryImages?: Array<{
    url: string;
    isPrimary?: boolean;
    altText?: string | null;
    visibility?: string | null;
  }>;
  PublisherName?: string | null;
  CollectionTagName?: string | null;
  TagName?: string | null;

  // Nested relations (from API response)
  Collection?: {
    Id: string;
    Name: string;
    Slug?: string | null;
    Description?: string | null;
    PrimaryImageUrl?: string | null;
    ImageUrl?: string | null;
    Year?: number;
    TotalItems?: number;
    Rarity?: string | null;
    PublisherName?: string | null;
    CollectionTagName?: string | null;
    TagName?: string | null;
    Publisher?: {
      Id: string;
      Name: string;
    };
    CollectionTag?: {
      Name?: string | null;
    };
  };

  // Computed fields from backend
  completionPercentage?: number;
  ownedItemsCount?: number;
  missingItemsCount?: number;
  totalItemsCount?: number;
  copiesCount?: number;
  incomingNewItemsCount?: number;
  marketStatus?: {
    exchange?: boolean;
    sale?: boolean;
    auction?: boolean;
    salePrice?: number;
    auctionMinimum?: number;
  };
  valueSummary?: {
    totalPricePaid?: number;
    totalEstimatedValue?: number;
  };
}

export interface UserItemResponse {
  Id: string;
  UserId: string;
  ItemId: string;
  UserCollectionId?: string | null;
  Status: string; // 'New' | 'Active' | 'InWishlist' | etc
  Condition: string;
  AcquisitionType: string;
  Quantity?: number;
  PricePaid?: number;
  Currency?: string | null;
  CurrentEstimatedValue?: number;
  Location?: string | null;
  StorageReference?: string | null;
  Nickname?: string | null;
  Notes?: string | null;
  SpecialCharacteristics?: string | null;
  CreatedAt: string;
  UpdatedAt: string;
  InventoryPrimaryImageUrl?: string | null;
  InventoryImages?: Array<{
    url: string;
    isPrimary?: boolean;
    altText?: string | null;
    visibility?: string | null;
  }>;

  // Nested item template
  Item?: {
    Id: string;
    Number?: string | number;
    Name: string;
    ImageUrl?: string | null;
    Description?: string | null;
    Rarity?: string | null;
    CollectionId: string;
    CollectionName?: string | null;
    PublisherName?: string | null;
    Collection?: {
      Id: string;
      Name: string;
      Slug?: string | null;
      PublisherName?: string | null;
      CollectionTagName?: string | null;
      TagName?: string | null;
      CollectionTag?: {
        Name?: string | null;
      };
    };
  };
}

export interface CollectionItemWithUserData {
  TemplateItem: UserItemResponse['Item'];
  OwnedCopies: UserItemResponse[];
  WishlistCopies: UserItemResponse[];
  DisplayCopies: UserItemResponse[];
  CopiesCount: number;
  TotalOwnedQuantity: number;
  TotalWishlistQuantity: number;
  TotalQuantity: number;
  HasOwned: boolean;
  HasWishlist: boolean;
  HasNewOwned: boolean;
  NewOwnedQuantity: number;
}

export interface CollectionItemsWithUserDataResponse {
  CollectionId: string;
  UserCollectionId?: string;
  Items: CollectionItemWithUserData[];
  TotalItems: number;
  TotalWithOwnedCopies: number;
  TotalInWishlist: number;
}

export interface CreateUserCollectionRequest {
  CollectionId: string;
  Status?: string;
  AcquisitionType?: string;
  Condition?: string;
}

export interface UpdateUserCollectionRequest {
  Status?: string;
  AcquisitionType?: string;
  Condition?: string;
  PricePaid?: number;
  Currency?: string;
  CurrentEstimatedValue?: number;
  Location?: string;
  StorageReference?: string;
  InventoryPrimaryImageUrl?: string;
  InventoryImages?: Array<{
    url: string;
    isPrimary?: boolean;
    altText?: string;
    sortOrder?: number;
    visibility?: string;
    source?: string;
  }>;
  Nickname?: string;
  Notes?: string;
  SpecialCharacteristics?: string;
}

export interface CreateUserItemRequest {
  ItemId: string;
  UserCollectionId?: string;
  Status?: string;
  Condition?: string;
  AcquisitionType?: string;
}

export interface UpdateUserItemRequest extends UpdateUserCollectionRequest {
  Quantity?: number;
}

/**
 * List Response Wrapper (re-uses the shared PaginatedResponse from wiki.contract)
 * Keeping local alias for backward-compat within this file only
 */
export type InventoryPaginatedResponse<T> = {
  items?: T[];
  data?: T[];
  total?: number;
  page?: number;
  limit?: number;
}

const isoDate = z.string().min(1);
const nullableString = z.string().nullable().optional();

const InventoryImageSchema = z.object({
  url: z.string().min(1),
  isPrimary: z.boolean().optional(),
  altText: nullableString,
  visibility: nullableString,
});

const CollectionRelationSchema = z.object({
  Id: z.string(),
  Name: z.string(),
  Slug: nullableString,
  Description: nullableString,
  PrimaryImageUrl: nullableString,
  ImageUrl: nullableString,
  Year: z.number().optional(),
  TotalItems: z.number().optional(),
  Rarity: nullableString,
  Publisher: z
    .object({
      Id: z.string(),
      Name: z.string(),
    })
    .optional(),
  PublisherName: nullableString,
  CollectionTagName: nullableString,
  TagName: nullableString,
  CollectionTag: z
    .object({
      Name: nullableString,
    })
    .optional(),
});

export const UserCollectionResponseSchema = z.object({
  Id: z.string(),
  UserId: z.string(),
  CollectionId: z.string(),
  Status: z.string(),
  AcquisitionType: z.string(),
  Condition: z.string(),
  PricePaid: z.number().optional(),
  Currency: nullableString,
  CurrentEstimatedValue: z.number().optional(),
  Location: nullableString,
  StorageReference: nullableString,
  Nickname: nullableString,
  Notes: nullableString,
  SpecialCharacteristics: nullableString,
  CreatedAt: isoDate,
  UpdatedAt: isoDate,
  CreatedBy: nullableString,
  SourceTransactionId: nullableString,
  Collection: CollectionRelationSchema.optional(),
  CollectionTagName: nullableString,
  PublisherName: nullableString,
  TagName: nullableString,
  completionPercentage: z.number().optional(),
  ownedItemsCount: z.number().optional(),
  missingItemsCount: z.number().optional(),
  totalItemsCount: z.number().optional(),
  copiesCount: z.number().optional(),
  incomingNewItemsCount: z.number().optional(),
  marketStatus: z
    .object({
      exchange: z.boolean().optional(),
      sale: z.boolean().optional(),
      auction: z.boolean().optional(),
      salePrice: z.number().optional(),
      auctionMinimum: z.number().optional(),
    })
    .optional(),
  valueSummary: z
    .object({
      totalPricePaid: z.number().optional(),
      totalEstimatedValue: z.number().optional(),
    })
    .optional(),
  InventoryPrimaryImageUrl: nullableString,
  InventoryImages: z.array(InventoryImageSchema).optional(),
});

export type UserCollectionResponseParsed = z.infer<typeof UserCollectionResponseSchema>;

const ItemRelationSchema = z.object({
  Id: z.string(),
  Number: z.union([z.number(), z.string()]).optional(),
  Name: z.string(),
  ImageUrl: nullableString,
  Description: nullableString,
  Rarity: nullableString,
  CollectionId: z.string(),
  CollectionName: nullableString,
  PublisherName: nullableString,
  Collection: z
    .object({
      Id: z.string(),
      Name: z.string(),
      Slug: nullableString,
      PublisherName: nullableString,
      CollectionTagName: nullableString,
      TagName: nullableString,
      CollectionTag: z
        .object({
          Name: nullableString,
        })
        .optional(),
    })
    .optional(),
});

export const UserItemResponseSchema = z.object({
  Id: z.string(),
  UserId: z.string(),
  ItemId: z.string(),
  UserCollectionId: nullableString,
  Status: z.string(),
  Condition: z.string(),
  AcquisitionType: z.string(),
  Quantity: z.number().optional(),
  PricePaid: z.number().optional(),
  Currency: nullableString,
  CurrentEstimatedValue: z.number().optional(),
  Location: nullableString,
  StorageReference: nullableString,
  Nickname: nullableString,
  Notes: nullableString,
  SpecialCharacteristics: nullableString,
  CreatedAt: isoDate,
  UpdatedAt: isoDate,
  InventoryPrimaryImageUrl: nullableString,
  InventoryImages: z.array(InventoryImageSchema).optional(),
  Item: ItemRelationSchema.optional(),
});

export type UserItemResponseParsed = z.infer<typeof UserItemResponseSchema>;

export const PaginatedCollectionSchema = z.object({
  items: z.array(UserCollectionResponseSchema).optional(),
  data: z.array(UserCollectionResponseSchema).optional(),
  total: z.number().optional(),
  page: z.number().optional(),
  limit: z.number().optional(),
});

export const PaginatedItemSchema = z.object({
  items: z.array(UserItemResponseSchema).optional(),
  data: z.array(UserItemResponseSchema).optional(),
  total: z.number().optional(),
  page: z.number().optional(),
  limit: z.number().optional(),
});

const CollectionItemWithUserDataSchema = z.object({
  TemplateItem: ItemRelationSchema,
  OwnedCopies: z.array(UserItemResponseSchema),
  WishlistCopies: z.array(UserItemResponseSchema),
  DisplayCopies: z.array(UserItemResponseSchema),
  CopiesCount: z.number(),
  TotalOwnedQuantity: z.number(),
  TotalWishlistQuantity: z.number(),
  TotalQuantity: z.number(),
  HasOwned: z.boolean(),
  HasWishlist: z.boolean(),
  HasNewOwned: z.boolean(),
  NewOwnedQuantity: z.number(),
});

export const CollectionItemsWithUserDataSchema = z.object({
  CollectionId: z.string(),
  UserCollectionId: z.string().optional(),
  Items: z.array(CollectionItemWithUserDataSchema),
  TotalItems: z.number(),
  TotalWithOwnedCopies: z.number(),
  TotalInWishlist: z.number(),
});

export type CollectionItemsWithUserDataParsed = z.infer<typeof CollectionItemsWithUserDataSchema>;

export function parseCollectionList(raw: unknown): UserCollectionResponseParsed[] {
  if (Array.isArray(raw)) {
    const result = z.array(UserCollectionResponseSchema).safeParse(raw);
    if (!result.success) {
      console.warn('[inventory.contracts] UserCollectionResponse array validation failed', result.error.flatten());
    }
    return result.success ? result.data : [];
  }

  const paged = PaginatedCollectionSchema.safeParse(raw);
  if (!paged.success) {
    console.warn('[inventory.contracts] PaginatedCollection validation failed', paged.error.flatten());
    return [];
  }
  return paged.data.items ?? paged.data.data ?? [];
}

export function parseCollection(raw: unknown): UserCollectionResponseParsed | null {
  const result = UserCollectionResponseSchema.safeParse(raw);
  if (!result.success) {
    console.warn('[inventory.contracts] UserCollectionResponse validation failed', result.error.flatten());
    return null;
  }
  return result.data;
}

export function parseItemList(raw: unknown): UserItemResponseParsed[] {
  if (Array.isArray(raw)) {
    const result = z.array(UserItemResponseSchema).safeParse(raw);
    if (!result.success) {
      console.warn('[inventory.contracts] UserItemResponse array validation failed', result.error.flatten());
    }
    return result.success ? result.data : [];
  }

  const paged = PaginatedItemSchema.safeParse(raw);
  if (!paged.success) {
    console.warn('[inventory.contracts] PaginatedItem validation failed', paged.error.flatten());
    return [];
  }
  return paged.data.items ?? paged.data.data ?? [];
}

export function parseItem(raw: unknown): UserItemResponseParsed | null {
  const result = UserItemResponseSchema.safeParse(raw);
  if (!result.success) {
    console.warn('[inventory.contracts] UserItemResponse validation failed', result.error.flatten());
    return null;
  }
  return result.data;
}

export function parseCollectionItemsWithUserData(raw: unknown): CollectionItemsWithUserDataParsed | null {
  const result = CollectionItemsWithUserDataSchema.safeParse(raw);
  if (!result.success) {
    console.warn('[inventory.contracts] CollectionItemsWithUserData validation failed', result.error.flatten());
    return null;
  }
  return result.data;
}
