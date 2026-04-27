'use client';

import { ShowcaseCollectionCard, ShowcaseCollectionList, ShowcaseItemCard, ShowcaseItemList } from '@/components/features';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { handleAuthError } from '@/utils/handle-auth-error';
import { inventoryApi, type MarketplaceItem } from '@collexionis/lib';
import { User } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

type ViewMode = 'card' | 'list';

// MyShowcase muestra SOLO los items en mercado: venta, intercambio y puja
const MARKET_STATUSES = new Set(['ForSale', 'ForTrade', 'ForAuction']);

const getUpdatedAt = (value: string | Date | undefined, fallback?: string | Date) => {
  const primary = value ? new Date(value).getTime() : 0;
  if (primary) return primary;
  return fallback ? new Date(fallback).getTime() : 0;
};

export default function MyShowcasePage() {
  const { setInspectorData } = useInspector();
  const { authUserId: userId } = useActorId();
  const [viewMode, setViewMode] = useState<ViewMode>('card');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<MarketplaceItem[]>([]);

  const fetchEntries = useCallback(async () => {
    if (!userId) {
      setEntries([]);
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      // Cargar colecciones e items en paralelo con timeout individual
      const fetchWithTimeout = async <T,>(promise: Promise<T>, ms: number = 10000): Promise<T | null> => {
        const timeoutPromise = new Promise<null>(resolve => setTimeout(() => resolve(null), ms));
        return Promise.race([promise, timeoutPromise]);
      };

      const [rawCollections, rawItems] = await Promise.all([
        fetchWithTimeout(inventoryApi.getMyCollections(userId, 1, 200)),
        fetchWithTimeout(inventoryApi.getMyItems(userId, 1, 200)),
      ]);

      const collectionsList = (Array.isArray(rawCollections) ? rawCollections : []).map((entry: any) => ({
        id: String(entry?.id || ''),
        userId: entry?.userId,
        status: String(entry?.status || ''),
        entityId: entry?.collectionId || entry?.collection?.id,
        name: entry?.collection?.name || entry?.name || 'Coleccion',
        slug: entry?.collection?.slug || '',
        imageUrl: entry?.collection?.imageUrl || entry?.collection?.thumbnailUrl || '',
        collectionTagName: entry?.collection?.manufacturer || entry?.collection?.tagName,
        collectionName: entry?.collection?.name,
        collectionYear: entry?.collection?.year,
        rarity: entry?.collection?.rarity,
        condition: entry?.condition,
        currency: entry?.currency || 'USD',
        nickname: entry?.nickname,
        updatedAt: entry?.updatedAt || new Date().toISOString(),
        createdAt: entry?.createdAt || new Date().toISOString(),
      }));

      const itemsList = (Array.isArray(rawItems) ? rawItems : []).map((entry: any) => ({
        id: String(entry?.id || ''),
        userId: entry?.userId,
        status: String(entry?.status || ''),
        entityId: entry?.itemId || entry?.item?.id,
        name: entry?.item?.name || 'Item',
        slug: entry?.item?.slug || '',
        imageUrl: entry?.item?.imageUrl || '',
        itemNumber: entry?.item?.number || undefined,
        collectionName: entry?.item?.collection?.name,
        collectionYear: entry?.item?.collection?.year,
        rarity: entry?.item?.rarity,
        condition: entry?.condition,
        currency: entry?.currency || 'USD',
        nickname: entry?.nickname,
        updatedAt: entry?.updatedAt || new Date().toISOString(),
        createdAt: entry?.createdAt || new Date().toISOString(),
      }));

      const marketCollections = (collectionsList || [])
        .filter((entry: any) => MARKET_STATUSES.has(entry.status))
        .map((entry: any) => ({
          id: entry.id,
          type: 'collection',
          userId: entry.userId || userId,
          status: entry.status,
          entityId: entry.entityId,
          name: entry.name,
          slug: entry.slug,
          imageUrl: entry.imageUrl,
          collectionTagName: entry.collectionTagName,
          collectionName: entry.collectionName,
          collectionYear: entry.collectionYear,
          rarity: entry.rarity,
          condition: entry.condition,
          currency: entry.currency,
          nickname: entry.nickname,
          updatedAt: entry.updatedAt,
          createdAt: entry.createdAt,
          needsItem: false,
          mutualMatch: false,
          perfectMatch: false,
          matchLevel: 'none' as const,
          highlight: 'none' as const,
          pulse: false,
          exchangeOptions: [],
          chainCandidates: [],
        })) as MarketplaceItem[];

      const marketItems = (itemsList || [])
        .filter((entry: any) => MARKET_STATUSES.has(entry.status))
        .map((entry: any) => ({
          id: entry.id,
          type: 'item',
          userId: entry.userId || userId,
          status: entry.status,
          entityId: entry.entityId,
          name: entry.name,
          slug: entry.slug,
          imageUrl: entry.imageUrl,
          itemNumber: entry.itemNumber,
          collectionName: entry.collectionName,
          collectionYear: entry.collectionYear,
          rarity: entry.rarity,
          condition: entry.condition,
          currency: entry.currency,
          nickname: entry.nickname,
          updatedAt: entry.updatedAt,
          createdAt: entry.createdAt,
          needsItem: false,
          mutualMatch: false,
          perfectMatch: false,
          matchLevel: 'none' as const,
          highlight: 'none' as const,
          pulse: false,
          exchangeOptions: [],
          chainCandidates: [],
        })) as MarketplaceItem[];

      setEntries([...marketCollections, ...marketItems]);
    } catch (err) {
      if (handleAuthError(err)) return;
      setError(err instanceof Error ? err.message : 'Error al cargar la vitrina');
    } finally {
      setIsLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void fetchEntries();
  }, [fetchEntries]);

  const sortedEntries = useMemo(() => {
    return [...entries].sort(
      (a, b) => getUpdatedAt(b.updatedAt, b.createdAt) - getUpdatedAt(a.updatedAt, a.createdAt)
    );
  }, [entries]);

  const rightAside = useMemo(
    () => (
      <span className="inline-flex items-center gap-2 text-[11px] text-muted-foreground">
        <User className="h-4 w-4" />
        {sortedEntries.length ? `${sortedEntries.length} listados` : 'Sin listados en vitrina'}
      </span>
    ),
    [sortedEntries.length]
  );

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Mi vitrina"
        subtitle="Tus listados activos para venta, intercambio y subasta."
        viewMode={viewMode}
        onViewModeChange={(mode) => setViewMode(mode as ViewMode)}
        showChecklist={false}
        rightAside={rightAside}
      />

      {error && (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {isLoading && (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      )}

      {!isLoading && sortedEntries.length === 0 && (
        <div className="mx-4 md:px-6 rounded-xl border border-border/25 bg-background/10 p-8 text-center">
          <div className="text-4xl">🧩</div>
          <div className="mt-3 text-sm font-semibold text-foreground">No hay listados disponibles</div>
          <div className="mt-1 text-sm text-muted-foreground">Cuando existan listados, apareceran aqui.</div>
        </div>
      )}

      {!isLoading && sortedEntries.length > 0 && (
        <div className={viewMode === 'card' ? 'px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4' : 'px-4 md:px-6 space-y-3'}>
          {sortedEntries.map((entry) => {
            if (entry.type === 'collection') {
              const cardData = {
                id: entry.id,
                name: entry.name,
                imageUrl: entry.imageUrl,
                collectionTagName: entry.collectionTagName,
                status: entry.status,
                matchLevel: entry.matchLevel,
                highlight: entry.highlight,
                pulse: entry.pulse,
              };

              const onSelect = () => {
                setInspectorData({
                  kind: 'showcase-collection',
                  id: entry.entityId,
                  userCollectionId: entry.id,
                  name: entry.name,
                  imageUrl: entry.imageUrl,
                  collection: {
                    id: entry.entityId,
                    name: entry.name,
                    manufacturer: entry.collectionTagName,
                  },
                  marketType: entry.status,
                  matchLevel: entry.matchLevel,
                  highlight: entry.highlight,
                  pulse: entry.pulse,
                  exchangeOptions: entry.exchangeOptions,
                  chainCandidates: entry.chainCandidates,
                });
              };

              return viewMode === 'card' ? (
                <ShowcaseCollectionCard key={entry.id} collection={cardData} onSelect={onSelect} />
              ) : (
                <ShowcaseCollectionList key={entry.id} collection={cardData} onSelect={onSelect} />
              );
            }

            const cardData = {
              id: entry.id,
              entityId: entry.entityId,
              name: entry.name,
              imageUrl: entry.imageUrl,
              collectionName: entry.collectionName,
              itemNumber: entry.itemNumber,
              status: entry.status,
              matchLevel: entry.matchLevel,
              highlight: entry.highlight,
              pulse: entry.pulse,
            };

            const onSelect = () => {
              setInspectorData({
                kind: 'showcase-item',
                id: entry.entityId,
                userItemId: entry.id,
                name: entry.name,
                number: entry.itemNumber,
                imageUrl: entry.imageUrl,
                collection: {
                  id: entry.entityId,
                  name: entry.collectionName || 'Coleccion',
                },
                marketType: entry.status,
                matchLevel: entry.matchLevel,
                highlight: entry.highlight,
                pulse: entry.pulse,
                exchangeOptions: entry.exchangeOptions,
                chainCandidates: entry.chainCandidates,
              });
            };

            return viewMode === 'card' ? (
              <ShowcaseItemCard key={entry.id} item={cardData} onSelect={onSelect} />
            ) : (
              <ShowcaseItemList key={entry.id} item={cardData} onSelect={onSelect} />
            );
          })}
        </div>
      )}
    </section>
  );
}
