/**
 * API Cliente para Search Service
 */
import { getApiBase, httpClient } from './client';
import { parseSearchResponse } from '../contracts/search.contract';
import type { SearchResponse } from '../contracts/search.contract';

const base = () => getApiBase('search', 'search');

export const searchApi = {
  /**
   * Búsqueda global en todas las tablas
   * Permite abortar via AbortSignal opcional
   * @param context - Tab/panel activo al momento de abrir búsqueda (e.g. 'MyCollections', 'Wiki')
   */
  async globalSearch(query: string, limit = 50, signal?: AbortSignal, context?: string, offset = 0): Promise<SearchResponse> {
    let url = `${base()}/global?q=${encodeURIComponent(query)}&limit=${limit}&offset=${offset}`;
    if (context) url += `&context=${encodeURIComponent(context)}`;
    const raw = await httpClient.get<unknown>(url, signal ? { signal } : undefined);
    return parseSearchResponse(raw);
  },
};
