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
    CollectionTypeName?: string | null;
    ContainerType?: string | null;
    // Catalog-level market aggregates (computed by inventory.catalog-stats)
    MarketPriceMin?: number | null;
    MarketPriceMax?: number | null;
    MarketPriceAvg?: number | null;
    MarketPriceMedian?: number | null;
    MarketPriceCurrency?: string | null;
    MarketPriceCount?: number | null;
    MarketStatsUpdatedAt?: string | null;
    LastTransactionAt?: string | null;
    LastTransactionPrice?: number | null;
    LastTransactionCurrency?: string | null;
    // Inventory live counters (Phase A — DB triggers, exact)
    TotalCopiesReported?: number | null;
    ListingsForSaleCount?: number | null;
    ListingsForTradeCount?: number | null;
    ListingsForAuctionCount?: number | null;
    WishlistCount?: number | null;
    AdvisorTrackedCount?: number | null;
    ListingsCreatedCount?: number | null;
    ListingsRemovedCount?: number | null;
    ClosedListingsCount?: number | null;
    TotalListingDurationSeconds?: number | null;
    FirstListingAt?: string | null;
    LastListingAt?: string | null;
    FirstDelistAt?: string | null;
    LastDelistAt?: string | null;
    Publisher?: {
      Id: string;
      Name: string;
    };
    CollectionTag?: {
      Name?: string | null;
    };
  };

  // Computed fields from backend
  CompletionPercentage?: number;
  OwnedItemsCount?: number;
  MissingItemsCount?: number;
  TotalItemsCount?: number;
  CopiesCount?: number;
  IncomingNewItemsCount?: number;
  MarketStatus?: {
    Exchange?: boolean;
    Sale?: boolean;
    Auction?: boolean;
    SalePrice?: number;
    AuctionMinimum?: number;
  };
  ValueSummary?: {
    TotalPricePaid?: number;
    TotalEstimatedValue?: number;
    AppraisedItemsCount?: number;
    UnappraisedItemsCount?: number;
    /** How many items in this copy have AcquisitionType=BundledWithCollection */
    BundledItemsCount?: number;
    /** Bundled items that still have no PricePaid (candidates for distribution) */
    UnevaluatedBundledItemsCount?: number;
    /** True when bundle PricePaid > 0 and there are unevaluated bundled items */
    CanDistribute?: boolean;
  };
}

export interface UserItemResponse {
  Id: string;
  UserId: string;
  ItemId: string;
  ItemVersionId?: string | null;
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
    Number?: string | number | null;
    Year?: number | null;
    Name: string;
    Slug?: string | null;
    ImageUrl?: string | null;
    Description?: string | null;
    Rarity?: string | null;
    Subset?: string | null;
    IsChase?: boolean;
    IsPromo?: boolean;
    IsError?: boolean;
    MarketPriceMin?: number | null;
    MarketPriceMax?: number | null;
    MarketPriceAvg?: number | null;
    MarketPriceMedian?: number | null;
    MarketPriceCurrency?: string | null;
    MarketPriceCount?: number | null;
    LastTransactionPrice?: number | null;
    LastTransactionAt?: string | null;
    LastTransactionCurrency?: string | null;
    TotalOwners?: number | null;
    TotalListings?: number | null;
    TotalCopiesReported?: number | null;
    ListingsForSaleCount?: number | null;
    ListingsForTradeCount?: number | null;
    ListingsForAuctionCount?: number | null;
    WishlistCount?: number | null;
    AdvisorTrackedCount?: number | null;
    ListingsCreatedCount?: number | null;
    ListingsRemovedCount?: number | null;
    ClosedListingsCount?: number | null;
    TotalListingDurationSeconds?: number | null;
    FirstListingAt?: string | null;
    LastListingAt?: string | null;
    FirstDelistAt?: string | null;
    LastDelistAt?: string | null;
    SalePrice?: number | null;
    AuctionMinimum?: number | null;
    TotalTransactionsCount?: number | null;
    TotalVolumeTraded?: number | null;
    FirstTransactionAt?: string | null;
    RarityScore?: number | null;
    Versions?: Array<{
      Id: string;
      ItemId: string;
      Year?: number | null;
      VersionName?: string | null;
      VersionCode?: string | null;
      Slug?: string | null;
      ColorVariant?: string | null;
      Finish?: string | null;
      NumberingType?: string | null;
      NumberingRange?: string | null;
      SerialNumberRange?: string | null;
      AutographDetails?: string | null;
      GradingService?: string | null;
      GradeValue?: string | null;
      EstimatedValue?: number | null;
      Currency?: string | null;
      Description?: string | null;
      CreatedAt?: string;
      ImageUrl?: string | null;
      Rarity?: string | null;
    }>;
    CollectionId: string;
    CollectionName?: string | null;
    PublisherName?: string | null;
    Collection?: {
      Id: string;
      Name: string;
      Slug?: string | null;
      Year?: number | null;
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
  UserCollectionId?: string | null;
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
  Currency?: string;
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
  ItemVersionId?: string;
  UserCollectionId?: string;
  Status?: string;
  Condition?: string;
  AcquisitionType?: string;
  Currency?: string;
}

export interface UpdateUserItemRequest extends UpdateUserCollectionRequest {
  Quantity?: number;
  ItemVersionId?: string | null;
  /**
   * Bind the UserItem to a specific UserCollection. Used when activating a
   * floating NEW copy that was visible across multiple UserCollections of the
   * same template — activation commits it to one. Pass null to unbind.
   */
  UserCollectionId?: string | null;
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
  CollectionTypeName: nullableString,
  ContainerType: nullableString,
  CollectionTag: z
    .object({
      Name: nullableString,
    })
    .optional(),
  // Catalog-level market aggregates
  MarketPriceMin: z.number().nullable().optional(),
  MarketPriceMax: z.number().nullable().optional(),
  MarketPriceAvg: z.number().nullable().optional(),
  MarketPriceMedian: z.number().nullable().optional(),
  MarketPriceCurrency: nullableString,
  MarketPriceCount: z.number().nullable().optional(),
  MarketStatsUpdatedAt: nullableString,
  LastTransactionAt: nullableString,
  LastTransactionPrice: z.number().nullable().optional(),
  LastTransactionCurrency: nullableString,
  // Inventory live counters (Phase A)
  TotalCopiesReported: z.number().nullable().optional(),
  ListingsForSaleCount: z.number().nullable().optional(),
  ListingsForTradeCount: z.number().nullable().optional(),
  ListingsForAuctionCount: z.number().nullable().optional(),
  WishlistCount: z.number().nullable().optional(),
  AdvisorTrackedCount: z.number().nullable().optional(),
  ListingsCreatedCount: z.number().nullable().optional(),
  ListingsRemovedCount: z.number().nullable().optional(),
  ClosedListingsCount: z.number().nullable().optional(),
  TotalListingDurationSeconds: z.number().nullable().optional(),
  FirstListingAt: nullableString,
  LastListingAt: nullableString,
  FirstDelistAt: nullableString,
  LastDelistAt: nullableString,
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
  CompletionPercentage: z.number().optional(),
  OwnedItemsCount: z.number().optional(),
  MissingItemsCount: z.number().optional(),
  TotalItemsCount: z.number().optional(),
  CopiesCount: z.number().optional(),
  IncomingNewItemsCount: z.number().optional(),
  MarketStatus: z
    .object({
      Exchange: z.boolean().optional(),
      Sale: z.boolean().optional(),
      Auction: z.boolean().optional(),
      SalePrice: z.number().optional(),
      AuctionMinimum: z.number().optional(),
    })
    .optional(),
  ValueSummary: z
    .object({
      TotalPricePaid: z.number().optional(),
      TotalEstimatedValue: z.number().optional(),
      AppraisedItemsCount: z.number().optional(),
      UnappraisedItemsCount: z.number().optional(),
      BundledItemsCount: z.number().optional(),
      UnevaluatedBundledItemsCount: z.number().optional(),
      CanDistribute: z.boolean().optional(),
    })
    .optional(),
  InventoryPrimaryImageUrl: nullableString,
  InventoryImages: z.array(InventoryImageSchema).optional(),
});

export type UserCollectionResponseParsed = z.infer<typeof UserCollectionResponseSchema>;

const ItemRelationSchema = z.object({
  Id: z.string(),
  Number: z.union([z.number(), z.string()]).nullable().optional(),
  Year: z.number().nullable().optional(),
  Name: z.string(),
  Slug: nullableString,
  ImageUrl: nullableString,
  Description: nullableString,
  Rarity: nullableString,
  Subset: nullableString,
  IsChase: z.boolean().optional(),
  IsPromo: z.boolean().optional(),
  IsError: z.boolean().optional(),
  MarketPriceMin: z.number().nullable().optional(),
  MarketPriceMax: z.number().nullable().optional(),
  MarketPriceAvg: z.number().nullable().optional(),
  MarketPriceMedian: z.number().nullable().optional(),
  MarketPriceCurrency: nullableString,
  MarketPriceCount: z.number().nullable().optional(),
  LastTransactionPrice: z.number().nullable().optional(),
  LastTransactionAt: nullableString,
  LastTransactionCurrency: nullableString,
  TotalOwners: z.number().nullable().optional(),
  TotalListings: z.number().nullable().optional(),
  TotalCopiesReported: z.number().nullable().optional(),
  ListingsForSaleCount: z.number().nullable().optional(),
  ListingsForTradeCount: z.number().nullable().optional(),
  ListingsForAuctionCount: z.number().nullable().optional(),
  WishlistCount: z.number().nullable().optional(),
  AdvisorTrackedCount: z.number().nullable().optional(),
  ListingsCreatedCount: z.number().nullable().optional(),
  ListingsRemovedCount: z.number().nullable().optional(),
  ClosedListingsCount: z.number().nullable().optional(),
  TotalListingDurationSeconds: z.number().nullable().optional(),
  FirstListingAt: nullableString,
  LastListingAt: nullableString,
  FirstDelistAt: nullableString,
  LastDelistAt: nullableString,
  SalePrice: z.number().nullable().optional(),
  AuctionMinimum: z.number().nullable().optional(),
  TotalTransactionsCount: z.number().nullable().optional(),
  TotalVolumeTraded: z.number().nullable().optional(),
  FirstTransactionAt: nullableString,
  RarityScore: z.number().nullable().optional(),
  Versions: z
    .array(
      z.object({
        Id: z.string(),
        ItemId: z.string(),
        Year: z.number().nullable().optional(),
        VersionName: nullableString,
        VersionCode: nullableString,
        Slug: nullableString,
        ColorVariant: nullableString,
        Finish: nullableString,
        NumberingType: nullableString,
        NumberingRange: nullableString,
        SerialNumberRange: nullableString,
        AutographDetails: nullableString,
        GradingService: nullableString,
        GradeValue: nullableString,
        EstimatedValue: z.number().nullable().optional(),
        Currency: nullableString,
        Description: nullableString,
        CreatedAt: isoDate.optional(),
        ImageUrl: nullableString,
        Rarity: nullableString,
      }),
    )
    .optional(),
  CollectionId: z.string(),
  CollectionName: nullableString,
  PublisherName: nullableString,
  Collection: z
    .object({
      Id: z.string(),
      Name: z.string(),
      Slug: nullableString,
      Year: z.number().nullable().optional(),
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
  ItemVersionId: nullableString,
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
  UserCollectionId: nullableString.optional(),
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
