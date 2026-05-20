import { useMutation, useQueryClient } from '@tanstack/react-query';
import { inventoryApi } from '@collexionis/lib/api';
import type { DisplayCollection, DisplayItem } from '@collexionis/lib/models';
import type { UpdateUserCollectionRequest, UpdateUserItemRequest } from '@collexionis/lib/contracts';
import { toAppError } from '@collexionis/lib/utils';

const collectionsKey = ['inventory', 'my-collections'] as const;
const itemsKey = ['inventory', 'my-items'] as const;

export function useInventoryMutations() {
  const queryClient = useQueryClient();

  const addCollection = useMutation({
    mutationFn: async (payload: {
      collectionId: string;
      status?: string;
      acquisitionType?: string;
      condition?: string;
    }) => {
      try {
        return await inventoryApi.addCollectionToInventory(payload);
      } catch (err) {
        throw toAppError(err);
      }
    },
    onMutate: async (payload) => {
      await queryClient.cancelQueries({ queryKey: collectionsKey });
      const previous = queryClient.getQueriesData<DisplayCollection[]>({ queryKey: collectionsKey });

      queryClient.setQueriesData<DisplayCollection[]>({ queryKey: collectionsKey }, (old) => {
        const optimistic: DisplayCollection = {
          Id: `optimistic-${Date.now()}`,
          UserId: '',
          CollectionId: payload.collectionId,
          Status: payload.status ?? 'Active',
          AcquisitionType: payload.acquisitionType ?? 'ManualEntry',
          Condition: payload.condition ?? 'NearMint',
          CreatedAt: new Date().toISOString(),
          UpdatedAt: new Date().toISOString(),
        };
        return [optimistic, ...(old ?? [])];
      });

      return { previous };
    },
    onError: (_error, _variables, context) => {
      context?.previous?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: collectionsKey });
    },
  });

  const updateCollection = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<UpdateUserCollectionRequest> & { Images?: string[] } }) => {
      try {
        return await inventoryApi.updateUserCollection(id, data);
      } catch (err) {
        throw toAppError(err);
      }
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: collectionsKey });
      const previous = queryClient.getQueriesData<DisplayCollection[]>({ queryKey: collectionsKey });

      queryClient.setQueriesData<DisplayCollection[]>({ queryKey: collectionsKey }, (old) =>
        (old ?? []).map((entry) => (entry.Id === id ? { ...entry, ...data, UpdatedAt: new Date().toISOString() } : entry))
      );

      return { previous };
    },
    onError: (_error, _variables, context) => {
      context?.previous?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: collectionsKey });
    },
  });

  const removeCollection = useMutation({
    mutationFn: async (id: string) => {
      try {
        await inventoryApi.removeUserCollection(id);
      } catch (err) {
        throw toAppError(err);
      }
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: collectionsKey });
      const previous = queryClient.getQueriesData<DisplayCollection[]>({ queryKey: collectionsKey });

      queryClient.setQueriesData<DisplayCollection[]>({ queryKey: collectionsKey }, (old) =>
        (old ?? []).filter((entry) => entry.Id !== id)
      );

      return { previous };
    },
    onError: (_error, _variables, context) => {
      context?.previous?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: collectionsKey });
      await queryClient.invalidateQueries({ queryKey: itemsKey });
    },
  });

  const addItem = useMutation({
    mutationFn: async (payload: {
      itemId: string;
      userCollectionId?: string;
      status?: string;
      acquisitionType?: string;
      condition?: string;
    }) => {
      try {
        return await inventoryApi.addItemToInventory(payload);
      } catch (err) {
        throw toAppError(err);
      }
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: itemsKey });
      await queryClient.invalidateQueries({ queryKey: collectionsKey });
    },
  });

  const updateItem = useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<UpdateUserItemRequest> & { Images?: string[] } }) => {
      try {
        return await inventoryApi.updateInventoryItem(id, data);
      } catch (err) {
        throw toAppError(err);
      }
    },
    onMutate: async ({ id, data }) => {
      await queryClient.cancelQueries({ queryKey: itemsKey });
      const previous = queryClient.getQueriesData<DisplayItem[]>({ queryKey: itemsKey });

      queryClient.setQueriesData<DisplayItem[]>({ queryKey: itemsKey }, (old) =>
        (old ?? []).map((entry) => (entry.Id === id ? { ...entry, ...data, UpdatedAt: new Date().toISOString() } : entry))
      );

      return { previous };
    },
    onError: (_error, _variables, context) => {
      context?.previous?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: itemsKey });
    },
  });

  const removeItem = useMutation({
    mutationFn: async (id: string) => {
      try {
        await inventoryApi.removeItemFromInventory(id);
      } catch (err) {
        throw toAppError(err);
      }
    },
    onMutate: async (id) => {
      await queryClient.cancelQueries({ queryKey: itemsKey });
      const previous = queryClient.getQueriesData<DisplayItem[]>({ queryKey: itemsKey });

      queryClient.setQueriesData<DisplayItem[]>({ queryKey: itemsKey }, (old) =>
        (old ?? []).filter((entry) => entry.Id !== id)
      );

      return { previous };
    },
    onError: (_error, _variables, context) => {
      context?.previous?.forEach(([key, data]) => {
        queryClient.setQueryData(key, data);
      });
    },
    onSettled: async () => {
      await queryClient.invalidateQueries({ queryKey: itemsKey });
      await queryClient.invalidateQueries({ queryKey: collectionsKey });
    },
  });

  return {
    addCollection,
    updateCollection,
    removeCollection,
    addItem,
    updateItem,
    removeItem,
  };
}
