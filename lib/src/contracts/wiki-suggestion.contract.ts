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
  Id: string;
  EntityType: 'collection' | 'item' | 'itemVersion';
  Name: string;
  ImageUrl?: string;
  CreatedAt?: string;
  Year?: number;
  Number?: number | string;
  TotalItems?: number;
  VersionCode?: string;
  PublisherName?: string;
  CollectionName?: string;
  ItemName?: string;
  Raw?: unknown;
};

export type WikiRecentTemplateFeed = {
  Items: WikiRecentTemplateEntry[];
  Page: number;
  Limit: number;
  HasMore: boolean;
};

export type SuggestCollectionPayload = {
  CollectionTypeId: string;
  PublisherId: string;
  Name: string;
  Slug: string;
  CollectionTagId?: string;
  Description?: string;
  ImageUrl?: string;
  OfficialUrl?: string;
  Year?: number;
  Edition?: string;
  Series?: string;
  TotalItems?: number;
  HasNumbering?: boolean;
  NumberingType?: string;
  HasContainer?: boolean;
  ContainerType?: string;
  ContainerCapacity?: number;
  SuggestedBy?: string;
};

export type SuggestPublisherPayload = {
  Name: string;
  Slug?: string;
  Description?: string;
  LogoUrl?: string;
  WebsiteUrl?: string;
  CountryCode?: string;
  FoundedYear?: number;
  OrganizationId?: string;
};

export type SuggestCollectionTagPayload = {
  Name: string;
  Slug?: string;
  Description?: string;
  CollectionTypeId?: string;
  ParentTagId?: string;
  ImageUrl?: string;
};

export type SuggestItemPayload = {
  CollectionId: string;
  ItemNumber: number;
  Number?: string;
  Name?: string;
  Description?: string;
  ImageUrl?: string;
  Subset?: string;
  IsChase?: boolean;
  IsPromo?: boolean;
  IsError?: boolean;
  SuggestedBy?: string;
};

export type SuggestItemVersionPayload = {
  ItemId: string;
  VersionName: string;
  VersionCode?: string;
  Slug: string;
  Description?: string;
  ImageUrl?: string;
  ColorVariant?: string;
  Finish?: string;
  SerialRange?: string;
  SerialNumberRange?: string;
  AutographDetails?: string;
  GradingService?: string;
  GradeValue?: string;
  NumberingType?: string;
  NumberingRange?: string;
  EstimatedValue?: number;
  Currency?: string;
  SuggestedBy?: string;
};
