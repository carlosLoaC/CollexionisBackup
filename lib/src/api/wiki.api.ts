/**
 * API Cliente para Wiki Service
 */
import { getApiBase, httpClient } from './client';
import type {
  SuggestCollectionPayload,
  SuggestCollectionTagPayload,
  SuggestItemPayload,
  SuggestItemVersionPayload,
  SuggestPublisherPayload,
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
    CollectionTypeId: String(data.CollectionTypeId || '').trim(),
    PublisherId: String(data.PublisherId || '').trim(),
    Name: String(data.Name || '').trim(),
    Slug: String(data.Slug || '').trim(),
    CollectionTagId: cleanText(data.CollectionTagId),
    Description: cleanText(data.Description),
    ImageUrl: cleanText(data.ImageUrl),
    OfficialUrl: cleanText(data.OfficialUrl),
    Year: Number.isFinite(data.Year) ? data.Year : undefined,
    Edition: cleanText(data.Edition),
    Series: cleanText(data.Series),
    TotalItems: Number.isFinite(data.TotalItems) ? data.TotalItems : undefined,
    HasNumbering: typeof data.HasNumbering === 'boolean' ? data.HasNumbering : undefined,
    NumberingType: cleanText(data.NumberingType),
    HasContainer: typeof data.HasContainer === 'boolean' ? data.HasContainer : undefined,
    ContainerType: cleanText(data.ContainerType),
    ContainerCapacity: Number.isFinite(data.ContainerCapacity) ? data.ContainerCapacity : undefined,
    SuggestedBy: cleanText(data.SuggestedBy),
  };
}

function sanitizeSuggestItemPayload(data: SuggestItemPayload): SuggestItemPayload {
  return {
    CollectionId: String(data.CollectionId || '').trim(),
    ItemNumber: Number(data.ItemNumber),
    Number: cleanText(data.Number),
    Name: cleanText(data.Name),
    Description: cleanText(data.Description),
    ImageUrl: cleanText(data.ImageUrl),
    Subset: cleanText(data.Subset),
    IsChase: typeof data.IsChase === 'boolean' ? data.IsChase : undefined,
    IsPromo: typeof data.IsPromo === 'boolean' ? data.IsPromo : undefined,
    IsError: typeof data.IsError === 'boolean' ? data.IsError : undefined,
    SuggestedBy: cleanText(data.SuggestedBy),
  };
}

function sanitizeSuggestItemVersionPayload(data: SuggestItemVersionPayload): SuggestItemVersionPayload {
  return {
    ItemId: String(data.ItemId || '').trim(),
    VersionName: String(data.VersionName || '').trim(),
    VersionCode: cleanText(data.VersionCode),
    Slug: String(data.Slug || '').trim(),
    Description: cleanText(data.Description),
    ImageUrl: cleanText(data.ImageUrl),
    ColorVariant: cleanText(data.ColorVariant),
    Finish: cleanText(data.Finish),
    SerialRange: cleanText(data.SerialRange),
    SerialNumberRange: cleanText(data.SerialNumberRange),
    AutographDetails: cleanText(data.AutographDetails),
    GradingService: cleanText(data.GradingService),
    GradeValue: cleanText(data.GradeValue),
    NumberingType: cleanText(data.NumberingType),
    NumberingRange: cleanText(data.NumberingRange),
    EstimatedValue: Number.isFinite(data.EstimatedValue) ? data.EstimatedValue : undefined,
    Currency: cleanText(data.Currency),
    SuggestedBy: cleanText(data.SuggestedBy),
  };
}

function sanitizeSuggestPublisherPayload(data: SuggestPublisherPayload): SuggestPublisherPayload {
  return {
    Name: String(data.Name || '').trim(),
    Slug: cleanText(data.Slug),
    Description: cleanText(data.Description),
    LogoUrl: cleanText(data.LogoUrl),
    WebsiteUrl: cleanText(data.WebsiteUrl),
    CountryCode: cleanText(data.CountryCode),
    FoundedYear: Number.isFinite(data.FoundedYear) ? data.FoundedYear : undefined,
    OrganizationId: cleanText(data.OrganizationId),
  };
}

function sanitizeSuggestCollectionTagPayload(data: SuggestCollectionTagPayload): SuggestCollectionTagPayload {
  return {
    Name: String(data.Name || '').trim(),
    Slug: cleanText(data.Slug),
    Description: cleanText(data.Description),
    CollectionTypeId: cleanText(data.CollectionTypeId),
    ParentTagId: cleanText(data.ParentTagId),
    ImageUrl: cleanText(data.ImageUrl),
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
  async suggestCollectionType(data: {
    Name: string;
    Description?: string;
    IconUrl?: string;
    MetadataType?: string;
    SupportsContainer?: boolean;
    DefaultContainerType?: string;
    DefaultNumberingType?: string;
  }): Promise<WikiRecord> {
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
  async suggestPublisher(data: SuggestPublisherPayload): Promise<WikiRecord> {
    return httpClient.post(`${base()}/publishers`, sanitizeSuggestPublisherPayload(data));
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
  async suggestCollectionTag(data: SuggestCollectionTagPayload): Promise<WikiRecord> {
    return httpClient.post(`${base()}/collection-tags`, sanitizeSuggestCollectionTagPayload(data));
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

    const normalize = (entityType: WikiRecentTemplateEntry['EntityType'], row: WikiRecord): WikiRecentTemplateEntry => {
      const publisher = (row.publisher as WikiRecord | undefined) || {};
      const collection = (row.collection as WikiRecord | undefined) || {};
      const item = (row.item as WikiRecord | undefined) || {};
      return {
      Id: String(row.id || ''),
      EntityType: entityType,
      Name: String(
        row.name ||
          row.versionName ||
          row.title ||
          row.slug ||
          'Sin nombre',
      ),
      ImageUrl: toText(row.imageUrl) || toText(row.image) || toText(row.thumbnailUrl),
      CreatedAt: toText(row.createdAt) || toText(row.created_at) || toText(row.updatedAt),
      Year: toNumber(row.year),
      Number: (typeof row.number === 'string' || typeof row.number === 'number')
        ? row.number
        : (typeof row.itemNumber === 'string' || typeof row.itemNumber === 'number' ? row.itemNumber : undefined),
      TotalItems: toNumber(row.totalItems) || toNumber(row.itemCount) || toNumber(row.itemsCount),
      VersionCode: toText(row.versionCode),
      PublisherName: toText(publisher.name) || toText(row.publisherName),
      CollectionName: toText(collection.name) || toText(row.collectionName),
      ItemName: toText(item.name) || toText(row.itemName),
      Raw: row,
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
        Items: items,
        Page: Number(response.page || page),
        Limit: Number(response.limit || limit),
        HasMore: Boolean(response.hasMore ?? items.length >= limit),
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
          const text = `${entry.Name} ${entry.PublisherName || ''} ${entry.CollectionName || ''} ${entry.ItemName || ''}`.toLowerCase();
          return text.includes(query);
        });
      }

      merged.sort((left, right) => {
        const l = new Date(left.CreatedAt || 0).getTime();
        const r = new Date(right.CreatedAt || 0).getTime();
        return r - l;
      });

      const start = (page - 1) * limit;
      const end = start + limit;
      const sliced = merged.slice(start, end);
      return {
        Items: sliced,
        Page: page,
        Limit: limit,
        HasMore: end < merged.length,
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

  /**
   * Wiki público — devuelve header (snapshot del catálogo), narrativa generada
   * y timeline cronológico de eventos aprobados/AUTO desde TemplateChangeAudit.
   * Sirve la vista enciclopédica por entidad ("Ver en Wiki" desde inspector).
   */
  async getEntityWiki(
    entityType: 'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'collectionType' | 'publisher',
    entityId: string,
    params?: { limit?: number },
  ): Promise<{
    entityType: 'COLLECTION' | 'ITEM' | 'ITEM_VERSION' | 'COLLECTION_TAG' | 'COLLECTION_TYPE' | 'PUBLISHER';
    entityId: string;
    header: WikiRecord;
    narrative: string[];
    related: WikiRecord;
    timeline: Array<{
      Id: string;
      Field: string;
      PreviousValue: WikiRecord | null;
      NewValue: WikiRecord | null;
      ActorId: string | null;
      ActorType: string;
      Source: string;
      TransactionId: string | null;
      Reason: string | null;
      Status: string;
      CreatedAt: string;
    }>;
  }> {
    const qs = new URLSearchParams();
    if (params?.limit) qs.set('limit', String(params.limit));
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return httpClient.get(`${base()}/${entityType}/${entityId}${suffix}`) as any;
  },
};
