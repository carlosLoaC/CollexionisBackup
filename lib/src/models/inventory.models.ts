/**
 * Inventory Display Models
 * These are the FRONTEND types (camelCase, with computed fields)
 * Used by UI components and hooks
 */

export interface DisplayCollection {
  // Core identity
  id: string;
  userId: string;
  collectionId: string;

  // Metadata
  status: string; // 'Active' | 'InWishlist' | 'ForSale' | etc
  acquisitionType: string;
  condition: string;
  nickname?: string;
  name?: string;
  imageUrl?: string;
  year?: number;
  rarity?: string;
  publisherName?: string;
  collectionTagName?: string;
  tagName?: string;

  // Valuation
  pricePaid?: number;
  currency?: string;
  currentEstimatedValue?: number;
  location?: string;

  // Inventory notes
  notes?: string;
  specialCharacteristics?: string;

  // Timestamps
  createdAt: Date;
  updatedAt: Date;

  // Relations (from backend)
  collection?: {
    id: string;
    name: string;
    slug?: string;
    description?: string;
    primaryImageUrl?: string;
    imageUrl?: string;
    year?: number;
    totalItems?: number;
    rarity?: string;
    publisherName?: string;
    collectionTagName?: string;
    tagName?: string;
    publisher?: {
      id: string;
      name: string;
    };
    collectionTag?: {
      name?: string;
    };
  };

  // Computed fields
  displayName: string; // Nickname or Collection.name
  isEditable: boolean; // Based on status
  completionPercentage?: number; // 0-100
  ownedItemsCount?: number;
  missingItemsCount?: number;
  totalItemsCount?: number;
  copiesCount?: number;

  // Market info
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

  // Images
  images?: string[];
  primaryImageUrl?: string;
  storageReference?: unknown;
  inventoryImages?: unknown;
  inventoryPrimaryImageUrl?: string;
}

export interface DisplayItem {
  // Core identity
  id: string;
  userId: string;
  itemId: string;
  userCollectionId?: string;

  // Status
  status: string; // 'New' | 'Active' | 'InWishlist' | etc
  condition: string;
  acquisitionType: string;
  quantity?: number;

  // Valuation
  pricePaid?: number;
  currency?: string;
  currentEstimatedValue?: number;
  location?: string;

  // Inventory notes
  nickname?: string;
  notes?: string;
  specialCharacteristics?: string;

  // Timestamps
  createdAt: Date;
  updatedAt: Date;

  // Relations
  item?: {
    id: string;
    number?: string | number;
    name: string;
    imageUrl?: string;
    description?: string;
    rarity?: string;
    collectionId: string;
    collection?: {
      id: string;
      name: string;
      slug?: string;
      publisherName?: string;
      collectionTagName?: string;
      tagName?: string;
      collectionTag?: {
        name?: string;
      };
    };
  };

  number?: string | number;
  name?: string;
  imageUrl?: string;
  rarity?: string;
  collectionName?: string;
  publisherName?: string;
  collectionTagName?: string;
  tagName?: string;

  // Computed
  displayName: string; // Item.name or nickname
  isEditable: boolean;
  isNew: boolean; // status === 'New'
  isWishlisted: boolean; // status === 'InWishlist'

  // Images
  images?: string[];
  primaryImageUrl?: string;
  storageReference?: unknown;
  inventoryImages?: unknown;
  inventoryPrimaryImageUrl?: string;
}

/**
 * Selection/Ownership status for UI
 */
export type OwnershipStatus = 'OWNED' | 'WISHLISTED' | 'MULTIPLE' | 'NONE';

export interface InventoryStats {
  totalCollections: number;
  totalItems: number;
  totalEstimatedValue?: number;
  completionPercentageAvg?: number;
  newItemsCount?: number;
  wishlistedCount?: number;
}
