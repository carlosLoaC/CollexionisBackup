export type WikiSuggestionEntityType =
  | 'publisher'
  | 'collectionType'
  | 'collectionTag'
  | 'collection'
  | 'item'
  | 'itemVersion';

export type WikiSuggestionStatus =
  | 'PENDING'
  | 'SIMILARITY_CHECK'
  | 'PUBLISHER_REVIEW'
  | 'COMMUNITY_VOTING'
  | 'SYSTEM_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'MERGED';

export type WikiRecentTemplateEntry = {
  id: string;
  entityType: 'collection' | 'item' | 'itemVersion';
  name: string;
  imageUrl?: string;
  createdAt?: string;
  year?: number;
  number?: number | string;
  totalItems?: number;
  versionCode?: string;
  publisherName?: string;
  collectionName?: string;
  itemName?: string;
  raw?: unknown;
};

export type WikiRecentTemplateFeed = {
  items: WikiRecentTemplateEntry[];
  page: number;
  limit: number;
  hasMore: boolean;
};

export type SuggestCollectionPayload = {
  collectionTypeId: string;
  publisherId: string;
  name: string;
  slug: string;
  collectionTagId?: string;
  description?: string;
  imageUrl?: string;
  officialUrl?: string;
  year?: number;
  edition?: string;
  series?: string;
  totalItems?: number;
  hasNumbering?: boolean;
  numberingType?: string;
  hasContainer?: boolean;
  containerType?: string;
  containerCapacity?: number;
  suggestedBy?: string;
};

export type SuggestItemPayload = {
  collectionId: string;
  itemNumber: number;
  number?: string;
  name?: string;
  description?: string;
  imageUrl?: string;
  subset?: string;
  isChase?: boolean;
  isPromo?: boolean;
  isError?: boolean;
  suggestedBy?: string;
};

export type SuggestItemVersionPayload = {
  itemId: string;
  versionName: string;
  versionCode?: string;
  slug: string;
  description?: string;
  imageUrl?: string;
  colorVariant?: string;
  finish?: string;
  serialRange?: string;
  serialNumberRange?: string;
  autographDetails?: string;
  gradingService?: string;
  gradeValue?: string;
  numberingType?: string;
  numberingRange?: string;
  suggestedBy?: string;
};
