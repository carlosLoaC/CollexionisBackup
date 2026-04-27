/**
 * Hook: useMyCollections (Web)
 * Fetches user's collections from inventory service
 * Returns typed DisplayCollection[] models (not raw API responses)
 *
 * ARCHITECTURE: Uses inventoryApi → DisplayCollection typed models
 * Web-specific: Uses fetch for server-side or client-side rendering
 */

import { useQuery } from '@tanstack/react-query';
import { inventoryApi } from '@collexionis/lib/api';
import type { DisplayCollection } from '@collexionis/lib/models';
import { toAppError } from '@collexionis/lib/utils';

export interface UseMyCollectionsOptions {
  page?: number;
  limit?: number;
  autoFetch?: boolean;
}

export interface UseMyCollectionsResult {
  collections: DisplayCollection[];
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  isRefetching: boolean;
}

/**
 * Hook to fetch user's collections with proper typing and error handling
 */
export function useMyCollections(options: UseMyCollectionsOptions = {}): UseMyCollectionsResult {
  const { page = 1, limit = 24, autoFetch = true } = options;
  const query = useQuery<DisplayCollection[], Error>({
    queryKey: ['inventory', 'my-collections', page, limit],
    enabled: autoFetch,
    queryFn: async () => {
      try {
        return await inventoryApi.getMyCollections(undefined, page, limit);
      } catch (err) {
        throw toAppError(err);
      }
    },
  });

  return {
    collections: query.data ?? [],
    loading: query.isLoading || query.isFetching,
    error: query.error ?? null,
    refetch: async () => {
      await query.refetch();
    },
    isRefetching: query.isRefetching,
  };
}
