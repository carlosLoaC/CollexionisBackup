'use client';

import { CollectionCard } from '@/components/features/Collection.card';
import { CollectionList } from '@/components/features/Collection.list';
import { ItemCard } from '@/components/features/Item.card';
import { ItemList } from '@/components/features/Item.list';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { inventoryApi } from '@collexionis/lib';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

type ViewMode = 'card' | 'list';

type WishlistCollectionEntry = {
  id: string;
  status: string;
  nickname?: string;
  condition?: string;
  collectionId?: string;
  collection?: any;
  collectionTagName?: string;
  totalItemsCount?: number;
  ownedItemsCount?: number;
  completionPercentage?: number;
};

type WishlistItemEntry = {
  id: string;
  status: string;
  nickname?: string;
  condition?: string;
  quantity?: number;
  itemId?: string;
  item?: any;
};

export default function WishlistPage() {
  const router = useRouter();
  const { setInspectorData } = useInspector();
  const [viewMode, setViewMode] = useState<ViewMode>('card');
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collections, setCollections] = useState<WishlistCollectionEntry[]>([]);
  const [items, setItems] = useState<WishlistItemEntry[]>([]);
  const [updatingIds, setUpdatingIds] = useState<Set<string>>(new Set());

  const { authUserId: userId, isLoading: actorLoading } = useActorId();

  const normalizeCollectionEntry = (entry: any): WishlistCollectionEntry => ({
    id: String(entry?.id || ''),
    status: String(entry?.status || ''),
    nickname: entry?.nickname,
    condition: entry?.condition,
    collectionId: entry?.collectionId,
    collection: entry?.collection,
    collectionTagName: entry?.collectionTagName,
    totalItemsCount: entry?.totalItemsCount,
    ownedItemsCount: entry?.ownedItemsCount,
    completionPercentage: entry?.completionPercentage,
  });

  const normalizeItemEntry = (entry: any): WishlistItemEntry => ({
    id: String(entry?.id || ''),
    status: String(entry?.status || ''),
    nickname: entry?.nickname,
    condition: entry?.condition,
    quantity: entry?.quantity,
    itemId: entry?.itemId,
    item: entry?.item,
  });

  const fetchWishlist = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!userId) {
      if (mode === 'initial') {
        setCollections([]);
        setItems([]);
        setIsInitialLoading(false);
      }
      setIsRefreshing(false);
      return;
    }

    try {
      if (mode === 'initial') setIsInitialLoading(true);
      else setIsRefreshing(true);
      setError(null);
      const [rawCollections, rawItems] = await Promise.all([
        inventoryApi.getMyCollections(userId, 1, 500),
        inventoryApi.getMyItems(userId, 1, 500),
      ]);

      const collectionList = (Array.isArray(rawCollections) ? rawCollections : []).map(normalizeCollectionEntry);
      const itemList = (Array.isArray(rawItems) ? rawItems : []).map(normalizeItemEntry);

      const filteredCollections = collectionList.filter((entry: any) => {
        return entry.status === 'InWishlist';
      });

      const filteredItems = itemList.filter((entry: any) => {
        return entry.status === 'InWishlist';
      });

      setCollections(filteredCollections);
      setItems(filteredItems);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar la wishlist');
      if (mode === 'initial') {
        setCollections([]);
        setItems([]);
      }
    } finally {
      if (mode === 'initial') setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, [userId]);

  useEffect(() => {
    fetchWishlist('initial');
  }, [fetchWishlist]);

  useEffect(() => {
    const handleCollectionsChanged = () => fetchWishlist('refresh');
    const handleItemsChanged = () => fetchWishlist('refresh');
    if (typeof window !== 'undefined') {
      window.addEventListener('inventory:collections-changed', handleCollectionsChanged);
      window.addEventListener('inventory:items-changed', handleItemsChanged);
      return () => {
        window.removeEventListener('inventory:collections-changed', handleCollectionsChanged);
        window.removeEventListener('inventory:items-changed', handleItemsChanged);
      };
    }
    return undefined;
  }, [fetchWishlist]);

  const handleActivateCollection = useCallback(
    async (entry: WishlistCollectionEntry) => {
      const id = entry.id;
      if (!id || updatingIds.has(id)) return;
      try {
        setUpdatingIds((prev) => new Set(prev).add(id));
        await inventoryApi.updateUserCollection(id, { status: 'Active' });
        if (typeof window !== 'undefined') {
          const collectionId = entry.collection?.id || entry.collectionId;
          window.dispatchEvent(
            new CustomEvent('inventory:collections-changed', { detail: { collectionId } })
          );
        }
      } catch (err) {
        console.error('Error activating collection:', err);
      } finally {
        setUpdatingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [updatingIds]
  );

  const handleActivateItem = useCallback(
    async (entry: WishlistItemEntry) => {
      const id = entry.id;
      if (!id || updatingIds.has(id)) return;
      try {
        setUpdatingIds((prev) => new Set(prev).add(id));
        await inventoryApi.updateInventoryItem(id, { status: 'Active' });
        if (typeof window !== 'undefined') {
          const itemId = entry.item?.id || entry.itemId;
          window.dispatchEvent(new CustomEvent('inventory:items-changed', { detail: { itemId } }));
        }
      } catch (err) {
        console.error('Error activating item:', err);
      } finally {
        setUpdatingIds((prev) => {
          const next = new Set(prev);
          next.delete(id);
          return next;
        });
      }
    },
    [updatingIds]
  );

  const hasResults = collections.length > 0 || items.length > 0;

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Wishlist"
        subtitle="Objetivos pendientes: colecciones e ítems marcados."
        viewMode={viewMode}
        onViewModeChange={(mode) => setViewMode(mode as ViewMode)}
        showChecklist={false}
        rightAside={
          <span className="inline-flex items-center gap-2">
            <span className="text-[11px]">{isRefreshing ? 'Actualizando…' : `${collections.length} · ${items.length}`}</span>
          </span>
        }
      />

      {error && (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {isInitialLoading && (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      )}

      {!isInitialLoading && !hasResults && (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/10 p-8 text-sm text-muted-foreground">
          Tu wishlist está vacía por ahora.
        </div>
      )}

      {!isInitialLoading && hasResults && (
        <div className="space-y-8">
          <div className="space-y-4">
            <div className="px-4 md:px-6">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Colecciones en wishlist
              </h3>
            </div>
            {viewMode === 'card' ? (
              <div className="px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {collections.map((entry) => {
                  const collectionId = entry.collection?.id || entry.collectionId;
                  const id = entry.id;
                  const isUpdating = updatingIds.has(id);
                  return (
                    <div key={id} className="flex justify-center">
                      <CollectionCard
                        id={collectionId}
                        name={entry.collection?.name}
                        tagName={
                          entry.collection?.collectionTag?.name ||
                          entry.collection?.CollectionTag?.name ||
                          entry.collection?.tagName ||
                          entry.collection?.collectionTagName ||
                          entry.collectionTagName
                        }
                        imageUrl={entry.collection?.imageUrl}
                        manufacturer={entry.collection?.publisher?.name}
                        itemsCount={entry.totalItemsCount ?? entry.collection?.totalItems}
                        ownedItemsCount={entry.ownedItemsCount || 0}
                        completionPercentage={entry.completionPercentage}
                        copiesCount={1}
                        year={entry.collection?.year}
                        actionLabel="Agregar"
                        onAction={() => handleActivateCollection(entry)}
                        actionDisabled={isUpdating}
                        onSelect={() => {
                          const destinationCollectionId = entry.collection?.id || entry.collectionId;
                          if (!destinationCollectionId) return;
                          router.push(`/Collector/MyItems/${destinationCollectionId}`);
                        }}
                        onInspect={() => {
                          const totalItemsCount = (entry.totalItemsCount ?? entry.collection?.totalItems) || 0;
                          const ownedItemsCount = entry.ownedItemsCount || 0;
                          const completionPercentage = entry.completionPercentage ?? 0;
                          setInspectorData({
                            kind: 'my-collection',
                            userCollectionId: id,
                            name: entry.collection?.name,
                            nickname: entry.nickname,
                            imageUrl: entry.collection?.imageUrl,
                            collection: {
                              id: collectionId,
                              name: entry.collection?.name,
                              year: entry.collection?.year,
                              manufacturer: entry.collection?.publisher?.name,
                              itemsCount: totalItemsCount,
                            },
                            stats: {
                              ownedItemsCount: ownedItemsCount,
                              totalItemsCount: totalItemsCount,
                              completionPercentage: completionPercentage,
                              totalCopies: 1,
                            },
                            userItems: [
                              {
                                id,
                                nickname: entry.nickname || 'copia 1',
                                condition: entry.condition,
                                status: entry.status as any,
                                completionPercentage: completionPercentage,
                                ownedItemsCount: ownedItemsCount,
                                totalCount: totalItemsCount,
                              },
                            ],
                            activeCopyIndex: 0,
                            status: entry.status as any,
                          });
                        }}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="px-4 md:px-6 space-y-2">
                {collections.map((entry) => {
                  const collectionId = entry.collection?.id || entry.collectionId;
                  const id = entry.id;
                  const isUpdating = updatingIds.has(id);
                  return (
                    <CollectionList
                      key={id}
                      id={collectionId}
                      name={entry.collection?.name}
                      tagName={
                        entry.collection?.collectionTag?.name ||
                        entry.collection?.CollectionTag?.name ||
                        entry.collection?.tagName ||
                        entry.collection?.collectionTagName ||
                        entry.collectionTagName
                      }
                      imageUrl={entry.collection?.imageUrl}
                      manufacturer={entry.collection?.publisher?.name}
                      year={entry.collection?.year}
                      copiesCount={1}
                      ownedItemsCount={entry.ownedItemsCount || 0}
                      totalItemsCount={entry.collection?.totalItems}
                      completionPercentage={entry.completionPercentage}
                      onSelect={() => {
                        if (!collectionId) return;
                        router.push(`/Collector/MyItems/${collectionId}`);
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-4">
            <div className="px-4 md:px-6">
              <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
                Items en wishlist
              </h3>
            </div>
            {viewMode === 'card' ? (
              <div className="px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {items.map((entry) => {
                  const itemId = entry.item?.id || entry.itemId;
                  const id = entry.id;
                  const isUpdating = updatingIds.has(id);
                  return (
                    <div key={id} className="flex justify-center">
                      <ItemCard
                        id={itemId}
                        name={entry.item?.name || `Item ${entry.item?.number || itemId}`}
                        number={entry.item?.number}
                        imageUrl={entry.item?.imageUrl}
                        manufacturer={entry.item?.collection?.publisher?.name}
                        year={entry.item?.collection?.year}
                        owned={false}
                        size="compact"
                        isActive={false}
                        onAdd={() => handleActivateItem(entry)}
                        onSelect={() => {
                          const destinationCollectionId = entry.item?.collection?.id;
                          if (destinationCollectionId) {
                            router.push(`/Collector/MyItems/${destinationCollectionId}`);
                            return;
                          }
                        }}
                        onInspect={() => {
                          setInspectorData({
                            kind: 'item',
                            id: itemId,
                            name: entry.item?.name,
                            number: entry.item?.number ? String(entry.item?.number) : undefined,
                            imageUrl: entry.item?.imageUrl,
                            userItems: [
                              {
                                id,
                                nickname: entry.nickname || 'copia 1',
                                condition: entry.condition,
                                quantity: entry.quantity || 1,
                                status: entry.status as any,
                              },
                            ],
                            activeCopyIndex: 0,
                            status: entry.status as any,
                            collection: {
                              id: entry.item?.collection?.id,
                              name: entry.item?.collection?.name,
                            },
                          });
                        }}
                        actionDisabled={isUpdating}
                      />
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="px-4 md:px-6 space-y-3">
                {items.map((entry) => {
                  const itemId = entry.item?.id || entry.itemId;
                  const id = entry.id;
                  const isUpdating = updatingIds.has(id);
                  return (
                    <ItemList
                      key={id}
                      id={itemId}
                      name={entry.item?.name}
                      number={entry.item?.number}
                      imageUrl={entry.item?.imageUrl}
                      rarity={entry.item?.rarity}
                      userStatus="WISHLISTED"
                      userCopies={1}
                      isActive={false}
                      onAdd={() => handleActivateItem(entry)}
                      actionDisabled={isUpdating}
                      onSelect={() => {
                        setInspectorData({
                          kind: 'item',
                          id: itemId,
                          name: entry.item?.name,
                          number: entry.item?.number ? String(entry.item?.number) : undefined,
                          imageUrl: entry.item?.imageUrl,
                          userItems: [
                            {
                              id,
                              nickname: entry.nickname || 'copia 1',
                              condition: entry.condition,
                              quantity: entry.quantity || 1,
                              status: entry.status as any,
                            },
                          ],
                          activeCopyIndex: 0,
                          status: entry.status as any,
                          collection: {
                            id: entry.item?.collection?.id,
                            name: entry.item?.collection?.name,
                          },
                        });
                      }}
                    />
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

