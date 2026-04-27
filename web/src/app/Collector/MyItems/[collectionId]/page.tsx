"use client";

import { ItemCard } from '@/components/features/Item.card';
import { ItemChecklist } from '@/components/features/Item.checklist';
import { ItemList } from '@/components/features/Item.list';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { cn } from '@/utils/utils';
import { inventoryApi, wikiApi } from '@collexionis/lib';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

interface ItemTemplate {
  id: string;
  name?: string;
  number?: string | number;
  imageUrl?: string;
}

const normalizeUserCollectionCopy = (copy: any) => ({
  id: String(copy?.id || ''),
  collectionId: copy?.collectionId,
  nickname: copy?.nickname,
});

const normalizeCollectionItemGroup = (group: any) => ({
  templateItem: group?.TemplateItem
    ? {
        id: String(group.TemplateItem.Id || ''),
        name: group.TemplateItem.Name,
        number: group.TemplateItem.Number,
        imageUrl: group.TemplateItem.ImageUrl,
        publisherName: group.TemplateItem.PublisherName,
        collection: group.TemplateItem.Collection
          ? {
              id: group.TemplateItem.Collection.Id,
              name: group.TemplateItem.Collection.Name,
              year: group.TemplateItem.Collection.Year,
              primaryImageUrl: group.TemplateItem.Collection.PrimaryImageUrl,
              imageUrl: group.TemplateItem.Collection.ImageUrl,
            }
          : undefined,
      }
    : undefined,
  ownedCopies: Array.isArray(group?.OwnedCopies)
    ? group.OwnedCopies.map((copy: any) => ({
        id: copy?.Id,
        userCollectionId: copy?.UserCollectionId,
        nickname: copy?.Nickname,
        condition: copy?.Condition,
        quantity: copy?.Quantity || 1,
        status: copy?.Status,
      }))
    : [],
  wishlistCopies: Array.isArray(group?.WishlistCopies)
    ? group.WishlistCopies.map((copy: any) => ({
        id: copy?.Id,
        userCollectionId: copy?.UserCollectionId,
        nickname: copy?.Nickname,
        condition: copy?.Condition,
        quantity: copy?.Quantity || 1,
        status: copy?.Status,
      }))
    : [],
  displayCopies: Array.isArray(group?.DisplayCopies)
    ? group.DisplayCopies.map((copy: any) => ({
        id: copy?.Id,
        userCollectionId: copy?.UserCollectionId,
        nickname: copy?.Nickname,
        condition: copy?.Condition,
        quantity: copy?.Quantity || 1,
        status: copy?.Status,
      }))
    : [],
  copiesCount: group?.CopiesCount || 0,
  totalOwnedQuantity: group?.TotalOwnedQuantity || 0,
  totalWishlistQuantity: group?.TotalWishlistQuantity || 0,
  hasOwned: Boolean(group?.HasOwned),
  hasWishlist: Boolean(group?.HasWishlist),
});

const normalizeCollectionItemsData = (payload: any) => ({
  items: Array.isArray(payload?.Items) ? payload.Items.map(normalizeCollectionItemGroup) : [],
});

type ViewMode = 'card' | 'list' | 'checklist';

export default function CollectionItemsPage() {
  const params = useParams<{ collectionId: string }>();
  const router = useRouter();
  const { setInspectorData } = useInspector();
  const collectionId = params?.collectionId as string;

  const { authUserId: userId, isLoading: actorLoading } = useActorId();

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collection, setCollection] = useState<any | null>(null);
  const [userCollectionCopies, setUserCollectionCopies] = useState<any[]>([]);
  const [activeCopyIndex, setActiveCopyIndex] = useState(0);
  const [collectionItemsData, setCollectionItemsData] = useState<any | null>(null);
  const [viewMode, setViewMode] = useState<ViewMode>('card');
  const [removingItemId, setRemovingItemId] = useState<string | null>(null);

  const busy = isInitialLoading || isRefreshing;

  const fetchData = useCallback(async (mode: 'initial' | 'refresh' = 'refresh', overrideActiveCopyIndex?: number) => {
    if (!collectionId) return;
    try {
      if (mode === 'initial') setIsInitialLoading(true);
      else setIsRefreshing(true);
      setError(null);

      // Obtener colección template
      const col = await wikiApi.getCollection(collectionId);
      setCollection(col);

      if (userId) {
        // Obtener copias del usuario de esta colección
        const copiesArray = await inventoryApi.getUserCollectionCopies(userId, collectionId);
        const filteredCopies = copiesArray.map(normalizeUserCollectionCopy).filter((copy: any) => {
          const copyCollectionId = copy.collectionId;
          return !copyCollectionId || String(copyCollectionId) === String(collectionId);
        });
        setUserCollectionCopies(filteredCopies);

        // Determinar el índice activo correcto
        const targetIndex = overrideActiveCopyIndex !== undefined
          ? overrideActiveCopyIndex
          : 0;

        setActiveCopyIndex(targetIndex);

        // Obtener items de la colección CON datos del usuario precalculados
        const activeUserCollectionId = filteredCopies[targetIndex]?.id;
        if (activeUserCollectionId) {
          const itemsData = normalizeCollectionItemsData(await inventoryApi.getCollectionItemsWithUserData(
            userId,
            collectionId,
            String(activeUserCollectionId),
          ));
          setCollectionItemsData(itemsData);
        } else {
          setCollectionItemsData(null);
        }
      } else {
        setUserCollectionCopies([]);
        setCollectionItemsData(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar ítems de la colección');
      if (mode === 'initial') {
        setCollection(null);
        setUserCollectionCopies([]);
        setCollectionItemsData(null);
      }
    } finally {
      if (mode === 'initial') setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, [collectionId, userId]);

  // Cuando cambia collectionId o userId, refetch
  useEffect(() => {
    if (!collectionId || !userId) return;
    fetchData('initial');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collectionId, userId]);

  // Event listener para cuando se agregan/quitan items
  useEffect(() => {
    const handleItemsChanged = () => {
      fetchData('refresh');
    };
    if (typeof window !== 'undefined') {
      window.addEventListener('inventory:items-changed', handleItemsChanged);
      return () => window.removeEventListener('inventory:items-changed', handleItemsChanged);
    }
    return undefined;
  }, [fetchData]);

  // Actualizar items cuando cambie la copia activa
  useEffect(() => {
    if (!userId || userCollectionCopies.length === 0) return;
    if (activeCopyIndex >= userCollectionCopies.length) return;

    const updateItemsForActiveCopy = async () => {
      try {
        setIsRefreshing(true);
        const activeUserCollectionId = userCollectionCopies[activeCopyIndex]?.id;
        if (!activeUserCollectionId) {
          setCollectionItemsData(null);
          setIsRefreshing(false);
          return;
        }

        // Obtener items con datos precalculados del backend
        const itemsData = normalizeCollectionItemsData(await inventoryApi.getCollectionItemsWithUserData(
          userId,
          collectionId,
          String(activeUserCollectionId),
        ));
        setCollectionItemsData(itemsData);
      } catch (err) {
        console.error('Error updating items for active copy:', err);
      } finally {
        setIsRefreshing(false);
      }
    };

    updateItemsForActiveCopy();
  }, [activeCopyIndex, userId, userCollectionCopies, collectionId]);

  const activeCopy = userCollectionCopies[activeCopyIndex];
  const activeNickname = activeCopy?.nickname || `Copia ${activeCopyIndex + 1}`;

  const handleAddItem = async (itemId: string, versionId?: string) => {
    if (!userId) {
      alert('Debes iniciar sesión para agregar items al inventario');
      return;
    }

    if (!activeCopy) {
      alert('Primero agrega una copia de esta colección a tu inventario');
      return;
    }

    try {
      console.log('Adding item to inventory:', { userId, itemId, userCollectionId: activeCopy.id, versionId });

      // Agregar item al inventario vinculado a la copia activa de la colección
      const result = await inventoryApi.addItemToInventory({
        userId,
        itemId,
        userCollectionId: activeCopy.id,
      });

      console.log('Item added successfully:', result);

      // Refrescar datos consolidados
      const activeUserCollectionId = activeCopy.id;
      const itemsData = normalizeCollectionItemsData(await inventoryApi.getCollectionItemsWithUserData(
        userId,
        collectionId,
        String(activeUserCollectionId),
      ));
      setCollectionItemsData(itemsData);

      // Enviar evento para actualizar otras vistas
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('inventory:items-changed'));
      }
    } catch (err: any) {
      console.error('Error adding item:', err);
      const errorMessage = err?.response?.data?.message || err?.message || 'Error desconocido';
      alert(`Error al agregar el item al inventario: ${errorMessage}`);
    }
  };

  const handleRemoveLastItemCopy = async (itemId: string) => {
    if (!userId || !activeCopy || removingItemId || !collectionItemsData) return;

    // Obtener el item del datos precalculados
    const itemData = collectionItemsData.items.find(
      (i: any) => String(i?.templateItem?.id || '') === itemId
    );
    if (!itemData || itemData.ownedCopies.length === 0) return;

    const lastCopy = itemData.ownedCopies[itemData.ownedCopies.length - 1];
    const lastCopyId = lastCopy?.id;
    if (!lastCopyId) return;

    setRemovingItemId(String(itemId));
    try {
      await inventoryApi.removeItemFromInventory(String(lastCopyId));

      const activeUserCollectionId = activeCopy.id;
      const itemsData = normalizeCollectionItemsData(await inventoryApi.getCollectionItemsWithUserData(
        userId,
        collectionId,
        String(activeUserCollectionId),
      ));
      setCollectionItemsData(itemsData);

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('inventory:items-changed'));
      }
    } catch (err: any) {
      console.error('Error removing item copy:', err);
      const errorMessage = err?.response?.data?.message || err?.message || 'Error desconocido';
      alert(`Error al eliminar la última copia: ${errorMessage}`);
    } finally {
      setRemovingItemId(null);
    }
  };

  const cycleCopy = (direction: 'prev' | 'next') => {
    if (userCollectionCopies.length <= 1) return;
    setActiveCopyIndex((prev) => {
      const next = direction === 'next' ? prev + 1 : prev - 1;
      return ((next % userCollectionCopies.length) + userCollectionCopies.length) % userCollectionCopies.length;
    });
  };

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title={collection?.name || 'Colección'}
        subtitle="Ítems y progreso por copia."
        onBack={() => router.push('/Collector/MyCollections')}
        backLabel="Mis colecciones"
        viewMode={viewMode}
        onViewModeChange={(mode) => setViewMode(mode as ViewMode)}
        showChecklist
        viewModeOrder={['checklist', 'list', 'card']}
        viewModeSelectedStyle="circle"
        actions={
          userCollectionCopies.length > 0 ? (
            <div className="flex items-center gap-1">
              <Button
                variant="ghost"
                size="sm"
                onClick={() => cycleCopy('prev')}
                disabled={userCollectionCopies.length <= 1}
                className={cn('h-8 px-2', userCollectionCopies.length <= 1 && 'opacity-40')}
                aria-label="Copia anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>
              <div className="px-2 text-sm text-accent font-medium whitespace-nowrap">
                {activeNickname}
              </div>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => cycleCopy('next')}
                disabled={userCollectionCopies.length <= 1}
                className={cn('h-8 px-2', userCollectionCopies.length <= 1 && 'opacity-40')}
                aria-label="Copia siguiente"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>
          ) : null
        }
        rightAside={
          userCollectionCopies.length > 0 ? (
            <span className="text-[11px]">
              {isRefreshing ? 'Actualizando…' : `Copia ${activeCopyIndex + 1} de ${userCollectionCopies.length}`}
            </span>
          ) : (
            <span className="text-[11px]">{busy ? 'Cargando…' : 'Sin copias'}</span>
          )
        }
      />

      {error ? (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      ) : null}

      {isInitialLoading ? (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      ) : null}

      {/* Mensaje cuando no hay copias de la colección */}
      {!isInitialLoading && !error && userCollectionCopies.length === 0 ? (
        <div className="px-4 md:px-6">
          <div className="rounded-xl border border-border/25 bg-background/10 p-6 text-center">
            <p className="text-sm text-muted-foreground">
              No tienes copias de esta colección en tu inventario.
            </p>
            <div className="mt-4">
              <Button onClick={() => router.push('/Collector/MyCollections')} variant="outline" size="sm">
                Ir a Mis colecciones
              </Button>
            </div>
          </div>
        </div>
      ) : null}

      {!isInitialLoading && !error && userCollectionCopies.length > 0 && collectionItemsData && (
        <>
          {viewMode === 'checklist' && (
            <div className="px-4 md:px-6 py-1">
              <div className="grid grid-cols-[repeat(auto-fill,minmax(44px,1fr))] justify-items-center gap-1 sm:grid-cols-[repeat(auto-fill,minmax(48px,1fr))] md:grid-cols-[repeat(auto-fill,minmax(52px,1fr))] md:gap-1.5">
                {collectionItemsData.items.map((itemData: any) => {
                  const templateItem = itemData.templateItem;
                  const copiesCount = itemData.copiesCount;
                  const templateItemId = String(templateItem?.id || '');
                  return (
                    <ItemChecklist
                      key={templateItemId}
                      id={templateItemId}
                      name={templateItem?.name}
                      number={templateItem?.number ? String(templateItem.number) : undefined}
                      copiesCount={copiesCount}
                      disabled={busy || removingItemId === templateItemId}
                      onAdd={(itemId) => {
                        void handleAddItem(itemId);
                      }}
                      onRemoveLast={(itemId) => {
                        void handleRemoveLastItemCopy(itemId);
                      }}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {viewMode === 'card' && (
            <div className="px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {collectionItemsData.items.map((itemData: any) => {
                const templateItem = itemData.templateItem;
                const ownedCopies = itemData.ownedCopies as any[];
                const displayCopies = itemData.displayCopies as any[];
                const totalOwnedQuantity = itemData.totalOwnedQuantity;
                const templateItemId = String(templateItem?.id || '');
                const templateImage = templateItem?.imageUrl || templateItem?.collection?.primaryImageUrl || templateItem?.collection?.imageUrl;

                return (
                  <div key={templateItemId} className="flex justify-center">
                    <ItemCard
                      id={templateItemId}
                      name={templateItem?.name || `Item ${templateItem?.number || templateItemId}`}
                      number={templateItem?.number ? String(templateItem.number) : undefined}
                      imageUrl={templateImage}
                      manufacturer={templateItem?.publisherName || collection?.publisher?.name}
                      year={templateItem?.collection?.year || collection?.year}
                      owned={ownedCopies.length > 0}
                      copiesCount={totalOwnedQuantity}
                      size="compact"
                      isActive={ownedCopies.length > 0}
                      onAdd={handleAddItem}
                      onSelect={() => {
                        // Abrir inspector con todas las copias del item
                        const copiesForInspector = displayCopies.map((copy: any, idx: number) => ({
                          id: copy.id,
                          userCollectionId: copy.userCollectionId,
                          nickname: copy.nickname || `copia ${idx + 1}`,
                          condition: copy.condition,
                          quantity: copy.quantity || 1,
                          status: copy.status,
                        }));
                        setInspectorData({
                          kind: 'item',
                          id: templateItemId,
                          name: templateItem?.name,
                          number: templateItem?.number ? String(templateItem.number) : undefined,
                          imageUrl: templateImage,
                          userItems: copiesForInspector,
                          activeCopyIndex: 0,
                          userCollectionId: activeCopy?.id,
                          collection: {
                            id: collectionId,
                            name: collection?.name,
                          },
                        });
                      }}
                      onVersionChange={() => {
                        // Actualizar inspector cuando cambie la versión
                        setInspectorData({
                          kind: 'item',
                          id: templateItemId,
                          name: templateItem?.name,
                          number: templateItem?.number ? String(templateItem.number) : undefined,
                          imageUrl: templateImage,
                          userItems: displayCopies.map((copy: any, idx: number) => ({
                            id: copy.id,
                            userCollectionId: copy.userCollectionId,
                            nickname: copy.nickname || `copia ${idx + 1}`,
                            condition: copy.condition,
                            quantity: copy.quantity || 1,
                            status: copy.status,
                          })),
                          activeCopyIndex: 0,
                          userCollectionId: activeCopy?.id,
                          collection: {
                            id: collectionId,
                            name: collection?.name,
                          },
                        });
                      }}
                    />
                  </div>
                );
              })}
            </div>
          )}

          {viewMode === 'list' && (
            <div className="px-4 md:px-6 py-4 space-y-2">
              {collectionItemsData.items.map((itemData: any) => {
                const templateItem = itemData.templateItem;
                const ownedCopies = itemData.ownedCopies as any[];
                const wishlistCopies = itemData.wishlistCopies as any[];
                const displayCopies = itemData.displayCopies as any[];
                const totalOwnedQuantity = itemData.totalOwnedQuantity;
                const hasWishlist = wishlistCopies.length > 0 && ownedCopies.length === 0;
                const templateItemId = String(templateItem?.id || '');
                const templateImage = templateItem?.imageUrl || templateItem?.collection?.primaryImageUrl || templateItem?.collection?.imageUrl;
                const userStatus = ownedCopies.length > 1 ? 'MULTIPLE' : ownedCopies.length > 0 ? 'OWNED' : hasWishlist ? 'WISHLISTED' : 'NONE';
                return (
                  <ItemList
                    key={templateItemId}
                    id={templateItemId}
                    name={templateItem?.name}
                    number={templateItem?.number ? String(templateItem.number) : undefined}
                    imageUrl={templateImage}
                    userStatus={userStatus}
                    userCopies={totalOwnedQuantity}
                    isActive={ownedCopies.length > 0}
                    onSelect={() => {
                      // Abrir inspector con todas las copias
                      const copiesForInspector = displayCopies.map((copy: any, idx: number) => ({
                        id: copy.id,
                        userCollectionId: copy.userCollectionId,
                        nickname: copy.nickname || `copia ${idx + 1}`,
                        condition: copy.condition,
                        quantity: copy.quantity || 1,
                        status: copy.status,
                      }));
                      setInspectorData({
                        kind: 'item',
                        id: templateItemId,
                        name: templateItem?.name,
                        number: templateItem?.number ? String(templateItem.number) : undefined,
                        imageUrl: templateImage,
                        userItems: copiesForInspector,
                        activeCopyIndex: 0,
                        userCollectionId: activeCopy?.id,
                        collection: {
                          id: collectionId,
                          name: collection?.name,
                        },
                      });
                    }}
                    onAdd={() => handleAddItem(templateItemId)}
                  />
                );
              })}
            </div>
          )}
        </>
      )}
    </section>
  );
}
