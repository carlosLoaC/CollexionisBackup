import { Rarity } from '../enums/rarity.enum';
import { ContainerType, MetadataType, NumberingType, SuggestionStatus } from '../enums/wiki.enums';

/**
 * Complex response contracts for WIKI module
 * Used for nested queries and detailed responses
 */

// ============================================
// BASE SUGGESTION METADATA
// ============================================
export interface SuggestionMetadata {
  suggestionStatus: SuggestionStatus;
  suggestedBy: string;
  suggestedByActor?: {
    id: string;
    username: string;
    displayName?: string;
  };
  approvedBy?: string;
  approvedByActor?: {
    id: string;
    username: string;
    displayName?: string;
  };
  approvedAt?: Date;
  rejectionReason?: string;
  similarityMatches?: SimilarityMatch[];
}

export interface SimilarityMatch {
  entityId: string;
  entityName: string;
  score: number; // 0-100
  reason?: string;
}

// ============================================
// PUBLISHER CONTRACTS
// ============================================
export interface PublisherResponse extends SuggestionMetadata {
  id: string;
  organizationId: string;
  name: string;
  slug: string;
  foundedYear?: number;
  website?: string;
  description?: string;
  logoUrl?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface PublisherWithOrganization extends PublisherResponse {
  organization: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string;
  };
}

export interface PublisherWithCollections extends PublisherResponse {
  collections: CollectionSummary[];
  totalCollections: number;
}

export interface PublisherWithStats extends PublisherResponse {
  stats: {
    totalCollections: number;
    totalItems: number;
    totalVersions: number;
    avgCollectionRating?: number;
    newestCollectionYear?: number;
    oldestCollectionYear?: number;
  };
}

// ============================================
// COLLECTION TYPE CONTRACTS
// ============================================
export interface CollectionTypeResponse extends SuggestionMetadata {
  id: string;
  name: string;
  slug: string;
  description?: string;
  metadataType: MetadataType;
  metadataSchema?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionTypeWithCounts extends CollectionTypeResponse {
  totalCollections: number;
  totalItems: number;
}

// ============================================
// COLLECTION TAG CONTRACTS
// ============================================
export interface CollectionTagResponse extends SuggestionMetadata {
  id: string;
  name: string;
  slug: string;
  description?: string;
  parentTagId?: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionTagWithHierarchy extends CollectionTagResponse {
  parentTag?: CollectionTagResponse;
  childTags: CollectionTagResponse[];
  totalCollections: number;
}

export interface CollectionTagTree extends CollectionTagResponse {
  children: CollectionTagTree[];
  depth: number;
}

// ============================================
// COLLECTION CONTRACTS
// ============================================
export interface CollectionSummary {
  id: string;
  name: string;
  slug: string;
  year?: number;
  edition?: string;
  thumbnailUrl?: string;
  rarity?: Rarity;
  totalItems?: number;
  msrp?: number;
  currency?: string;
}

export interface CollectionResponse extends SuggestionMetadata {
  id: string;
  collectionTypeId: string;
  publisherId?: string;
  name: string;
  slug: string;
  year?: number;
  edition?: string;
  totalItems?: number;
  hasNumbering: boolean;
  numberingType?: NumberingType;
  containerType?: ContainerType;
  rarity?: Rarity;
  msrp?: number;
  estimatedValue?: number;
  currency: string;
  releaseDate?: Date;
  description?: string;
  thumbnailUrl?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface CollectionWithRelations extends CollectionResponse {
  collectionType: {
    id: string;
    name: string;
    slug: string;
    metadataType: MetadataType;
  };
  publisher?: {
    id: string;
    name: string;
    slug: string;
    logoUrl?: string;
  };
}

export interface CollectionWithItems extends CollectionWithRelations {
  items: ItemSummary[];
  itemCount: number;
}

export interface CollectionFull extends CollectionWithRelations {
  items: ItemWithVersions[];
  itemCount: number;
  versionCount: number;
  stats: {
    totalVariants: number;
    chaseCount: number;
    promoCount: number;
    errorCount: number;
    rarityDistribution: Record<Rarity, number>;
  };
}

// ============================================
// ITEM CONTRACTS
// ============================================
export interface ItemSummary {
  id: string;
  collectionId: string;
  number?: string;
  name: string;
  rarity?: Rarity;
  thumbnailUrl?: string;
  isChase: boolean;
  isPromo: boolean;
  isError: boolean;
  versionCount?: number;
}

export interface ItemResponse extends SuggestionMetadata {
  id: string;
  collectionId: string;
  number?: string;
  name: string;
  slug: string;
  rarity?: Rarity;
  subset?: string;
  isChase: boolean;
  isPromo: boolean;
  isError: boolean;
  description?: string;
  thumbnailUrl?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface ItemWithCollection extends ItemResponse {
  collection: {
    id: string;
    name: string;
    slug: string;
    year?: number;
    publisher?: {
      id: string;
      name: string;
      slug: string;
    };
  };
}

export interface ItemWithVersions extends ItemResponse {
  versions: ItemVersionResponse[];
  versionCount: number;
}

export interface ItemFull extends ItemResponse {
  collection: CollectionWithRelations;
  versions: ItemVersionWithStats[];
  stats: {
    totalVersions: number;
    autographedCount: number;
    gradedCount: number;
    serialNumberedCount: number;
    minEstimatedValue?: number;
    maxEstimatedValue?: number;
  };
}

// ============================================
// ITEM VERSION CONTRACTS
// ============================================
export interface ItemVersionResponse extends SuggestionMetadata {
  id: string;
  itemId: string;
  versionName: string;
  versionCode: string;
  slug: string;
  colorVariant?: string;
  finish?: string;
  isSerialNumbered: boolean;
  serialNumberRange?: string;
  isAutographed: boolean;
  autographDetails?: string;
  isGraded: boolean;
  gradingService?: string;
  gradeValue?: string;
  estimatedValue?: number;
  currency: string;
  description?: string;
  imageUrl?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
  updatedAt: Date;
}

export interface ItemVersionWithItem extends ItemVersionResponse {
  item: {
    id: string;
    name: string;
    slug: string;
    number?: string;
    rarity?: Rarity;
    collection: {
      id: string;
      name: string;
      slug: string;
      year?: number;
    };
  };
}

export interface ItemVersionWithStats extends ItemVersionResponse {
  stats: {
    totalOwned: number;
    avgUserRating?: number;
    marketValue?: number;
    priceHistory?: Array<{
      date: Date;
      value: number;
      source: string;
    }>;
  };
}

// ============================================
// SEARCH & PAGINATION
// ============================================
export interface PaginatedResponse<T> {
  data: T[];
  pagination: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
    hasPrev: boolean;
  };
}

export interface SearchFilters {
  status?: SuggestionStatus[];
  rarity?: Rarity[];
  year?: {
    min?: number;
    max?: number;
  };
  price?: {
    min?: number;
    max?: number;
  };
  tags?: string[];
  publisherId?: string;
  collectionTypeId?: string;
  collectionId?: string;
  hasVersions?: boolean;
  isChase?: boolean;
  isPromo?: boolean;
  isError?: boolean;
  isSerialNumbered?: boolean;
  isAutographed?: boolean;
  isGraded?: boolean;
}

export interface SearchSortOptions {
  field: string;
  order: 'asc' | 'desc';
}

// ============================================
// SIMILARITY & WORKFLOW
// ============================================
export interface SimilarityCheckResult {
  entityType: 'publisher' | 'collectionType' | 'collectionTag' | 'collection' | 'item' | 'itemVersion';
  entityId: string;
  matches: SimilarityMatch[];
  hasHighConfidenceMatch: boolean; // score >= 80
  recommendation: 'approve' | 'review' | 'merge';
  suggestedMergeTarget?: string;
}

export interface WorkflowTransitionResult {
  success: boolean;
  previousStatus: SuggestionStatus;
  newStatus: SuggestionStatus;
  message?: string;
  nextSteps?: string[];
}

export interface ApprovalResult {
  success: boolean;
  entityId: string;
  approvedBy: string;
  approvedAt: Date;
  merged: boolean;
  mergedIntoId?: string;
  message?: string;
}

export interface RejectionResult {
  success: boolean;
  entityId: string;
  rejectedBy: string;
  reason: string;
  canResubmit: boolean;
  message?: string;
}

// ============================================
// STATISTICS & ANALYTICS
// ============================================
export interface WikiStats {
  publishers: {
    total: number;
    pending: number;
    approved: number;
    rejected: number;
  };
  collectionTypes: {
    total: number;
    pending: number;
    approved: number;
  };
  collections: {
    total: number;
    pending: number;
    approved: number;
    byYear: Record<number, number>;
    byRarity: Record<Rarity, number>;
  };
  items: {
    total: number;
    pending: number;
    approved: number;
    chaseCount: number;
    promoCount: number;
    errorCount: number;
  };
  itemVersions: {
    total: number;
    pending: number;
    approved: number;
    autographedCount: number;
    gradedCount: number;
    serialNumberedCount: number;
  };
}

export interface ContributorStats {
  actorId: string;
  totalSuggestions: number;
  approvedSuggestions: number;
  rejectedSuggestions: number;
  pendingSuggestions: number;
  approvalRate: number; // percentage
  contributionsByType: {
    publishers: number;
    collectionTypes: number;
    collectionTags: number;
    collections: number;
    items: number;
    itemVersions: number;
  };
  recentActivity: Array<{
    entityType: string;
    entityId: string;
    entityName: string;
    action: 'suggested' | 'approved' | 'rejected';
    timestamp: Date;
  }>;
}
