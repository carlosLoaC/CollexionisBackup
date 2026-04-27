// Simple in-memory search cache for frontend-only usage
// Key: query string, Value: search response object

interface SearchCacheEntry<T> {
  results: T[];
  allowCreate: boolean;
  queryText: string;
  highestScore: number;
}

class SimpleCache<T> {
  private store = new Map<string, SearchCacheEntry<T>>();

  get(key: string): SearchCacheEntry<T> | undefined {
    return this.store.get(key);
  }

  set(key: string, value: SearchCacheEntry<T>): void {
    this.store.set(key, value);
  }

  clear(): void {
    this.store.clear();
  }
}

interface CollectionType {
  id: string;
  name: string;
  slug: string;
  description?: string;
  similarity_score?: number;
}

interface Publisher {
  id: string;
  name: string;
  slug: string;
  description?: string;
  similarity_score?: number;
}

interface CollectionTag {
  id: string;
  name: string;
  slug: string;
  description?: string;
  similarity_score?: number;
}

interface Collection {
  id: string;
  name: string;
  slug?: string;
  similarity_score?: number;
}

export const collectionTypeCache = new SimpleCache<CollectionType>();
export const collectionCache = new SimpleCache<Collection>();
export const publisherCache = new SimpleCache<Publisher>();
export const collectionTagCache = new SimpleCache<CollectionTag>();

