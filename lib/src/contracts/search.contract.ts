import { z } from 'zod';

export type CollectionSearchData = {
  type: 'collection';
  itemsCount: number;
  year: number | null;
  publisherName: string | null;
  collectionTagName: string | null;
};

export type ItemSearchData = {
  type: 'item';
  number: string | number | null;
  collectionId: string;
  collectionName: string;
  publisherName: string | null;
  year: number | null;
};

export type ItemVersionSearchData = {
  type: 'itemVersion';
  itemId: string;
  itemName: string;
  collectionName: string;
  versionCode: string | null;
  estimatedValue: number | null;
  currency: string;
};

export type ProfileSearchData = {
  type: 'profile';
  username: string | null;
  city: string | null;
  countryCode: string | null;
};

export type CollectionTagSearchData = {
  type: 'collectionTag';
  slug: string;
  totalCollections: number;
  relatedCollections: Array<{
    id: string;
    name: string;
    slug: string;
    imageUrl: string | null;
  }>;
};

export type OrganizationSearchData = {
  type: 'organization';
  source: 'organization' | 'publisher';
  organizationType: string | null;
  status: string | null;
  website: string | null;
  organizationId: string | null;
  totalCollections: number | null;
  totalItems: number | null;
  verified: boolean | null;
};

export type ClanSearchData = {
  type: 'clan';
  organizationType: string | null;
  status: string | null;
  memberCount: number | null;
  visibility: string | null;
};

export type SearchResultData =
  | CollectionSearchData
  | ItemSearchData
  | ItemVersionSearchData
  | ProfileSearchData
  | CollectionTagSearchData
  | OrganizationSearchData
  | ClanSearchData;

export interface SearchResult {
  type: 'collection' | 'item' | 'itemVersion' | 'profile' | 'clan' | 'organization' | 'collectionTag';
  id: string;
  name: string;
  imageUrl?: string;
  description?: string;
  context?: string;
  score: number;
  data?: SearchResultData;
}

export interface SearchResponse {
  success: boolean;
  query: string;
  context?: string | null;
  count: number;
  total?: number;
  limit?: number;
  offset?: number;
  hasMore?: boolean;
  results: SearchResult[];
}

const searchResultBaseSchema = z.object({
  type: z.enum(['collection', 'item', 'itemVersion', 'profile', 'clan', 'organization', 'collectionTag']),
  id: z.string().min(1),
  name: z.string().min(1),
  imageUrl: z.string().optional(),
  description: z.string().optional(),
  context: z.string().optional(),
  score: z.number(),
  data: z.unknown().optional(),
});

export const searchResponseSchema = z.object({
  success: z.boolean(),
  query: z.string(),
  context: z.string().nullable().optional(),
  count: z.number(),
  total: z.number().optional(),
  limit: z.number().optional(),
  offset: z.number().optional(),
  hasMore: z.boolean().optional(),
  results: z.array(searchResultBaseSchema),
});

export function parseSearchResponse(value: unknown): SearchResponse {
  return searchResponseSchema.parse(value) as SearchResponse;
}
