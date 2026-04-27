/**
 * API Cliente para Wiki Service
 */
import { getApiBase, httpClient } from './client';
import type {
  SuggestCollectionPayload,
  SuggestItemPayload,
  SuggestItemVersionPayload,
  WikiRecentTemplateEntry,
  WikiRecentTemplateFeed,
  WikiSuggestionEntityType,
  WikiSuggestionStatus,
} from '../contracts/wiki-suggestion.contract';

const base = () => getApiBase('wiki', 'wiki');

type WikiRecord = Record<string, unknown>;
type WikiListResponse = {
  items?: WikiRecord[];
  results?: WikiRecord[];
  similarCollections?: WikiRecord[];
  similarItems?: WikiRecord[];
  allowCreate?: boolean;
  highestScore?: number;
  queryText?: string;
  page?: number;
  limit?: number;
  hasMore?: boolean;
  [key: string]: unknown;
};

const cleanText = (value?: string) => {
  const trimmed = value?.trim();
  return trimmed ? trimmed : undefined;
};

const toText = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return undefined;
};

function sanitizeSuggestCollectionPayload(data: SuggestCollectionPayload): SuggestCollectionPayload {
  return {
    collectionTypeId: String(data.collectionTypeId || '').trim(),
    publisherId: String(data.publisherId || '').trim(),
    name: String(data.name || '').trim(),
    slug: String(data.slug || '').trim(),
    collectionTagId: cleanText(data.collectionTagId),
    description: cleanText(data.description),
    imageUrl: cleanText(data.imageUrl),
    officialUrl: cleanText(data.officialUrl),
    year: Number.isFinite(data.year) ? data.year : undefined,
    edition: cleanText(data.edition),
    series: cleanText(data.series),
    totalItems: Number.isFinite(data.totalItems) ? data.totalItems : undefined,
    hasNumbering: typeof data.hasNumbering === 'boolean' ? data.hasNumbering : undefined,
    numberingType: cleanText(data.numberingType),
    hasContainer: typeof data.hasContainer === 'boolean' ? data.hasContainer : undefined,
    containerType: cleanText(data.containerType),
    containerCapacity: Number.isFinite(data.containerCapacity) ? data.containerCapacity : undefined,
    suggestedBy: cleanText(data.suggestedBy),
  };
}

function sanitizeSuggestItemPayload(data: SuggestItemPayload): SuggestItemPayload {
  return {
    collectionId: String(data.collectionId || '').trim(),
    itemNumber: Number(data.itemNumber),
    number: cleanText(data.number),
    name: cleanText(data.name),
    description: cleanText(data.description),
    imageUrl: cleanText(data.imageUrl),
    subset: cleanText(data.subset),
    isChase: typeof data.isChase === 'boolean' ? data.isChase : undefined,
    isPromo: typeof data.isPromo === 'boolean' ? data.isPromo : undefined,
    isError: typeof data.isError === 'boolean' ? data.isError : undefined,
    suggestedBy: cleanText(data.suggestedBy),
  };
}

function sanitizeSuggestItemVersionPayload(data: SuggestItemVersionPayload): SuggestItemVersionPayload {
  return {
    itemId: String(data.itemId || '').trim(),
    versionName: String(data.versionName || '').trim(),
    versionCode: cleanText(data.versionCode),
    slug: String(data.slug || '').trim(),
    description: cleanText(data.description),
    imageUrl: cleanText(data.imageUrl),
    colorVariant: cleanText(data.colorVariant),
    finish: cleanText(data.finish),
    serialRange: cleanText(data.serialRange),
    serialNumberRange: cleanText(data.serialNumberRange),
    autographDetails: cleanText(data.autographDetails),
    gradingService: cleanText(data.gradingService),
    gradeValue: cleanText(data.gradeValue),
    numberingType: cleanText(data.numberingType),
    numberingRange: cleanText(data.numberingRange),
    suggestedBy: cleanText(data.suggestedBy),
  };
}

export const wikiApi = {
  async getAdminSuggestions(params?: {
    entityType?: WikiSuggestionEntityType;
    status?: WikiSuggestionStatus;
    q?: string;
    page?: number;
    limit?: number;
  }): Promise<WikiListResponse> {
    const query = new URLSearchParams();
    if (params?.entityType) query.set('entityType', params.entityType);
    if (params?.status) query.set('status', params.status);
    if (params?.q) query.set('q', params.q);
    if (params?.page) query.set('page', String(params.page));
    if (params?.limit) query.set('limit', String(params.limit));

    const suffix = query.toString() ? `?${query.toString()}` : '';
    return httpClient.get(`${base()}/admin/suggestions${suffix}`);
  },

  async approveSuggestion(
    entityType: WikiSuggestionEntityType,
    id: string,
    actorId?: string,
  ): Promise<WikiRecord> {
    void actorId;
    return httpClient.patch(`${base()}/admin/suggestions/${entityType}/${id}/approve`, {});
  },

  async rejectSuggestion(
    entityType: WikiSuggestionEntityType,
    id: string,
    actorId: string,
    reason: string,
  ): Promise<WikiRecord> {
    void actorId;
    return httpClient.patch(`${base()}/admin/suggestions/${entityType}/${id}/reject`, { reason });
  },

  async recheckSuggestionSimilarity(entityType: WikiSuggestionEntityType, id: string): Promise<WikiRecord> {
    return httpClient.patch(`${base()}/admin/suggestions/${entityType}/${id}/recheck-similarity`, {});
  },

  async deleteSuggestion(entityType: WikiSuggestionEntityType, id: string, hard = false): Promise<WikiRecord> {
    return httpClient.delete(`${base()}/admin/suggestions/${entityType}/${id}?hard=${hard ? 'true' : 'false'}`);
  },

  async purgeSuggestions(data: {
    entityTypes?: WikiSuggestionEntityType[];
    statuses?: WikiSuggestionStatus[];
    olderThanDays?: number;
    limit?: number;
  }): Promise<WikiRecord> {
    return httpClient.post(`${base()}/admin/suggestions/purge`, data);
  },

  /**
   * Obtener tipos de colección
   */
  async getCollectionTypes(): Promise<WikiListResponse> {
    return httpClient.get(`${base()}/collection-types`);
  },

  /**
   * Buscar tipos de colección
   */
  async searchCollectionTypes(query: string): Promise<WikiRecord[]> {
    const data = await httpClient.get<WikiListResponse>(`${base()}/collection-types/search?q=${encodeURIComponent(query)}`);
    return Array.isArray(data?.results) ? data.results : [];
  },

  /**
   * Sugerir tipo de colección
   */
  async suggestCollectionType(data: { name: string; description?: string; iconUrl?: string }): Promise<WikiRecord> {
    return httpClient.post(`${base()}/collection-types`, data);
  },

  /**
   * Obtener colecciones
   */
  async getCollections(params?: { typeId?: string; publisherId?: string; page?: number; limit?: number }): Promise<WikiListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.typeId) searchParams.append('typeId', params.typeId);
    if (params?.publisherId) searchParams.append('publisherId', params.publisherId);
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());

    const queryString = searchParams.toString();
    return httpClient.get(`${base()}/collections${queryString ? `?${queryString}` : ''}`);
  },

  /**
   * Buscar colecciones
   */
  async searchCollections(query: string): Promise<WikiListResponse> {
    const data = await httpClient.get<WikiListResponse>(`${base()}/collections/search?q=${encodeURIComponent(query)}`);
    const similarCollections = Array.isArray(data?.similarCollections)
      ? data.similarCollections
      : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.results)
      ? data.results
      : [];

    return {
      ...data,
      items: Array.isArray(data?.items) ? data.items : similarCollections,
      results: Array.isArray(data?.results) ? data.results : similarCollections,
      similarCollections,
      allowCreate: typeof data?.allowCreate === 'boolean' ? data.allowCreate : true,
      highestScore: typeof data?.highestScore === 'number' ? data.highestScore : 0,
      queryText: typeof data?.queryText === 'string' ? data.queryText : query,
    };
  },

  /**
   * Obtener detalles de una colección
   */
  async getCollection(collectionId: string): Promise<WikiRecord> {
    return httpClient.get(`${base()}/collections/${collectionId}`);
  },

  /**
   * Obtener items de una colección
   */
  async getCollectionItems(collectionId: string): Promise<WikiListResponse> {
    const params = new URLSearchParams({ collectionId });
    return httpClient.get(`${base()}/items?${params.toString()}`);
  },

  /**
   * Sugerir colección
   */
  async suggestCollection(data: SuggestCollectionPayload): Promise<WikiRecord> {
    return httpClient.post(`${base()}/collections`, sanitizeSuggestCollectionPayload(data));
  },

  /**
   * Obtener publishers
   */
  async getPublishers(): Promise<WikiListResponse> {
    return httpClient.get(`${base()}/publishers`);
  },

  /**
   * Buscar publishers
   */
  async searchPublishers(query: string): Promise<WikiRecord[]> {
    const data = await httpClient.get<WikiListResponse>(`${base()}/publishers/search?q=${encodeURIComponent(query)}`);
    return Array.isArray(data?.results) ? data.results : [];
  },

  /**
   * Sugerir publisher
   */
  async suggestPublisher(data: {
    name: string;
    description?: string;
    logoUrl?: string;
    websiteUrl?: string;
    countryCode?: string;
    foundedYear?: number;
  }): Promise<WikiRecord> {
    return httpClient.post(`${base()}/publishers`, data);
  },

  /**
   * Buscar tags de colección
   */
  async searchCollectionTags(query: string, collectionTypeId?: string): Promise<WikiRecord[]> {
    const params = new URLSearchParams({ q: query });
    if (collectionTypeId) params.append('collectionTypeId', collectionTypeId);
    const data = await httpClient.get<WikiListResponse>(`${base()}/collection-tags/search?${params.toString()}`);
    return Array.isArray(data?.results) ? data.results : [];
  },

  /**
   * Sugerir etiqueta/tag de colección
   */
  async suggestCollectionTag(data: {
    name: string;
    slug?: string;
    description?: string;
    collectionTypeId?: string;
    imageUrl?: string;
  }): Promise<WikiRecord> {
    return httpClient.post(`${base()}/collection-tags`, data);
  },
  /**
   * Buscar items
   */
  async searchItems(query: string): Promise<WikiListResponse> {
    const data = await httpClient.get<WikiListResponse>(`${base()}/items/search?q=${encodeURIComponent(query)}`);
    const similarItems = Array.isArray(data?.similarItems)
      ? data.similarItems
      : Array.isArray(data?.items)
      ? data.items
      : Array.isArray(data?.results)
      ? data.results
      : [];

    return {
      ...data,
      items: Array.isArray(data?.items) ? data.items : similarItems,
      results: Array.isArray(data?.results) ? data.results : similarItems,
      similarItems,
      allowCreate: typeof data?.allowCreate === 'boolean' ? data.allowCreate : true,
      highestScore: typeof data?.highestScore === 'number' ? data.highestScore : 0,
      queryText: typeof data?.queryText === 'string' ? data.queryText : query,
    };
  },

  /**
   * Obtener items (listado paginado)
   */
  async getItems(params?: { collectionId?: string; page?: number; limit?: number }): Promise<WikiListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.collectionId) searchParams.append('collectionId', params.collectionId);
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    const queryString = searchParams.toString();
    return httpClient.get(`${base()}/items${queryString ? `?${queryString}` : ''}`);
  },

  /**
   * Obtener detalle de item por id
   */
  async getItem(itemId: string): Promise<WikiRecord> {
    return httpClient.get(`${base()}/items/${itemId}`);
  },

  /**
   * Obtener versiones de item (listado paginado)
   */
  async getItemVersions(params?: { itemId?: string; page?: number; limit?: number }): Promise<WikiListResponse> {
    const searchParams = new URLSearchParams();
    if (params?.itemId) searchParams.append('itemId', params.itemId);
    if (params?.page) searchParams.append('page', params.page.toString());
    if (params?.limit) searchParams.append('limit', params.limit.toString());
    const queryString = searchParams.toString();
    return httpClient.get(`${base()}/item-versions${queryString ? `?${queryString}` : ''}`);
  },

  /**
   * Obtener detalle de item version por id
   */
  async getItemVersion(itemVersionId: string): Promise<WikiRecord> {
    return httpClient.get(`${base()}/item-versions/${itemVersionId}`);
  },

  /**
   * Feed unificado reciente para plantillas (collections, items, item versions).
   */
  async getRecentTemplatesFeed(params?: { page?: number; limit?: number; q?: string }): Promise<WikiRecentTemplateFeed> {
    const page = Math.max(1, Number(params?.page || 1));
    const limit = Math.max(1, Math.min(100, Number(params?.limit || 24)));
    const query = (params?.q || '').trim().toLowerCase();

    const qs = new URLSearchParams();
    qs.set('page', String(page));
    qs.set('limit', String(limit));
    if (query) qs.set('q', query);

    const normalize = (entityType: WikiRecentTemplateEntry['entityType'], row: WikiRecord): WikiRecentTemplateEntry => {
      const publisher = (row.publisher as WikiRecord | undefined) || {};
      const collection = (row.collection as WikiRecord | undefined) || {};
      const item = (row.item as WikiRecord | undefined) || {};
      return {
      id: String(row.id || ''),
      entityType,
      name: String(
        row.name ||
          row.versionName ||
          row.title ||
          row.slug ||
          'Sin nombre',
      ),
      imageUrl: toText(row.imageUrl) || toText(row.image) || toText(row.thumbnailUrl),
      createdAt: toText(row.createdAt) || toText(row.created_at) || toText(row.updatedAt),
      year: toNumber(row.year),
      number: (typeof row.number === 'string' || typeof row.number === 'number')
        ? row.number
        : (typeof row.itemNumber === 'string' || typeof row.itemNumber === 'number' ? row.itemNumber : undefined),
      totalItems: toNumber(row.totalItems) || toNumber(row.itemCount) || toNumber(row.itemsCount),
      versionCode: toText(row.versionCode),
      publisherName: toText(publisher.name) || toText(row.publisherName),
      collectionName: toText(collection.name) || toText(row.collectionName),
      itemName: toText(item.name) || toText(row.itemName),
      raw: row,
    };
    };

    try {
      const response = await httpClient.get<WikiListResponse>(`${base()}/feed/recent-templates?${qs.toString()}`);
      const rawItems = Array.isArray(response?.items)
        ? response.items
        : [];

      const items: WikiRecentTemplateEntry[] = rawItems
        .map((row) => {
          const entry = row as WikiRecord;
          const apiType = String(entry?.entityType || entry?.type || '').toLowerCase();
          if (apiType === 'collection') return normalize('collection', entry);
          if (apiType === 'item') return normalize('item', entry);
          if (apiType === 'itemversion' || apiType === 'item_version') return normalize('itemVersion', entry);
          return null;
        })
        .filter(Boolean) as WikiRecentTemplateEntry[];

      return {
        items,
        page: Number(response.page || page),
        limit: Number(response.limit || limit),
        hasMore: Boolean(response.hasMore ?? items.length >= limit),
      };
    } catch {
      const aggregateLimit = Math.max(30, limit * 2);
      const [collectionsRaw, itemsRaw, itemVersionsRaw] = await Promise.all([
        this.getCollections({ page: 1, limit: aggregateLimit }).catch(() => ({ items: [] } as WikiListResponse)),
        this.getItems({ page: 1, limit: aggregateLimit }).catch(() => ({ items: [] } as WikiListResponse)),
        this.getItemVersions({ page: 1, limit: aggregateLimit }).catch(() => ({ items: [] } as WikiListResponse)),
      ]);

      const collections = (collectionsRaw?.items || [])
        .map((row: WikiRecord) => normalize('collection', row));
      const items = (itemsRaw?.items || [])
        .map((row: WikiRecord) => normalize('item', row));
      const itemVersions = (itemVersionsRaw?.items || [])
        .map((row: WikiRecord) => normalize('itemVersion', row));

      let merged = [...collections, ...items, ...itemVersions];
      if (query) {
        merged = merged.filter((entry) => {
          const text = `${entry.name} ${entry.publisherName || ''} ${entry.collectionName || ''} ${entry.itemName || ''}`.toLowerCase();
          return text.includes(query);
        });
      }

      merged.sort((left, right) => {
        const l = new Date(left.createdAt || 0).getTime();
        const r = new Date(right.createdAt || 0).getTime();
        return r - l;
      });

      const start = (page - 1) * limit;
      const end = start + limit;
      const sliced = merged.slice(start, end);
      return {
        items: sliced,
        page,
        limit,
        hasMore: end < merged.length,
      };
    }
  },

  /**
   * Sugerir item para una colección
   */
  async suggestItem(data: SuggestItemPayload): Promise<WikiRecord> {
    return httpClient.post(`${base()}/items`, sanitizeSuggestItemPayload(data));
  },

  /**
   * Sugerir versión de item
   */
  async suggestItemVersion(data: SuggestItemVersionPayload): Promise<WikiRecord> {
    return httpClient.post(`${base()}/item-versions`, sanitizeSuggestItemVersionPayload(data));
  },

  /**
   * Actualizar colección wiki (con lógica de sugerencia)
   */
  async updateCollection(id: string, data: Partial<WikiRecord>): Promise<WikiRecord> {
    return httpClient.patch(`${base()}/collections/${id}`, data);
  },

  /**
   * Actualizar item wiki (con lógica de sugerencia)
   */
  async updateItem(id: string, data: Partial<WikiRecord>): Promise<WikiRecord> {
    return httpClient.patch(`${base()}/items/${id}`, data);
  },

  /**
   * Actualizar versión de item wiki (con lógica de sugerencia)
   */
  async updateItemVersion(id: string, data: Partial<WikiRecord>): Promise<WikiRecord> {
    return httpClient.patch(`${base()}/item-versions/${id}`, data);
  },
};
