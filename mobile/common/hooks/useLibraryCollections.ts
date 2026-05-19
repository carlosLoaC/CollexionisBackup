/**
 * Hook: useLibraryCollections
 * Fetches the user's library collections from inventory service
 * Returns typed DisplayCollection[] models (not raw API responses)
 *
 * ARCHITECTURE: Uses inventoryApi → DisplayCollection typed models
 */

import { useQuery } from '@tanstack/react-query';
import { inventoryApi } from '@collexionis/lib/api';
import type { DisplayCollection } from '@collexionis/lib/models';
import { toAppError } from '@collexionis/lib/utils';

export interface UseLibraryCollectionsOptions {
  page?: number;
  limit?: number;
  autoFetch?: boolean;
}

export interface UseLibraryCollectionsResult {
  collections: DisplayCollection[];
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  isRefetching: boolean;
}

/**
 * Hook to fetch user's collections with proper typing and error handling
 */
export function useLibraryCollections(options: UseLibraryCollectionsOptions = {}): UseLibraryCollectionsResult {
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
