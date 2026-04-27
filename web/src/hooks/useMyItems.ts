/**
 * Hook: useMyItems (Web)
 * Fetches user's items from inventory service
 * Returns typed DisplayItem[] models (not raw API responses)
 *
 * ARCHITECTURE: Uses inventoryApi → DisplayItem typed models
 * Web-specific: Uses fetch for server-side or client-side rendering
 */

import { useQuery } from '@tanstack/react-query';
import { inventoryApi } from '@collexionis/lib/api';
import type { DisplayItem } from '@collexionis/lib/models';
import { toAppError } from '@collexionis/lib/utils';

export interface UseMyItemsOptions {
  page?: number;
  limit?: number;
  userCollectionId?: string;
  collectionId?: string;
  autoFetch?: boolean;
}

export interface UseMyItemsResult {
  items: DisplayItem[];
  loading: boolean;
  error: Error | null;
  refetch: () => Promise<void>;
  isRefetching: boolean;
}

/**
 * Hook to fetch user's items with proper typing and error handling
 */
export function useMyItems(options: UseMyItemsOptions = {}): UseMyItemsResult {
  const {
    page = 1,
    limit = 24,
    userCollectionId,
    collectionId,
    autoFetch = true,
  } = options;

  const query = useQuery<DisplayItem[], Error>({
    queryKey: ['inventory', 'my-items', page, limit, userCollectionId ?? null, collectionId ?? null],
    enabled: autoFetch,
    queryFn: async () => {
      try {
        return await inventoryApi.getMyItems(undefined, page, limit, {
          userCollectionId,
          collectionId,
        });
      } catch (err) {
        throw toAppError(err);
      }
    },
  });

  return {
    items: query.data ?? [],
    loading: query.isLoading || query.isFetching,
    error: query.error ?? null,
    refetch: async () => {
      await query.refetch();
    },
    isRefetching: query.isRefetching,
  };
}
