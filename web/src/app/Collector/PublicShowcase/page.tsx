'use client';

import { ShowcaseCollectionCard, ShowcaseCollectionList, ShowcaseItemCard, ShowcaseItemList } from '@/components/features';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { handleAuthError } from '@/utils/handle-auth-error';
import { cn } from '@/utils/utils';
import { inventoryApi, tradingApi, type MarketplaceItem } from '@collexionis/lib';
import { Sparkles } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';

type ViewMode = 'card' | 'list';
const ALLOWED_MARKET_STATUSES: Array<MarketplaceItem['status']> = ['ForSale', 'ForTrade', 'ForAuction'];

const getUpdatedAt = (value: string | Date | undefined, fallback?: string | Date) => {
  const primary = value ? new Date(value).getTime() : 0;
  if (primary) return primary;
  return fallback ? new Date(fallback).getTime() : 0;
};

function normalizeInventoryCopy(row: any) {
  return {
    ...row,
    id: row?.id ?? row?.Id ?? null,
    itemId: row?.itemId ?? row?.ItemId ?? row?.item?.id ?? null,
  };
}

export default function PublicShowcasePage() {
  const { setInspectorData } = useInspector();
  const { actorId, authUserId, isLoading: isActorLoading } = useActorId();
  const requesterId = actorId || authUserId;
  const [viewMode, setViewMode] = useState<ViewMode>('card');
  const [isLoading, setIsLoading] = useState(true);
  const [submittingOfferId, setSubmittingOfferId] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<MarketplaceItem[]>([]);
  const [actionEntry, setActionEntry] = useState<MarketplaceItem | null>(null);
  const [actionOptions, setActionOptions] = useState<Array<{ userItemId: string; name: string; rarity?: string }>>([]);
  const [selectedOptionId, setSelectedOptionId] = useState<string | null>(null);
  const [offerAmount, setOfferAmount] = useState('');

  const fetchEntries = useCallback(async () => {
    console.log('[PublicShowcase] 🔄 fetchEntries called, isActorLoading=%s, requesterId=%s', isActorLoading, requesterId);

    if (isActorLoading) {
      console.log('[PublicShowcase] ⏳ Still loading actor, skipping fetch');
      return;
    }

    if (!requesterId) {
      console.log('[PublicShowcase] ❌ No requesterId available');
      setEntries([]);
      setError('No se pudo resolver el actor. Inicia sesion para ver la vitrina.');
      setIsLoading(false);
      return;
    }

    try {
      setIsLoading(true);
      setError(null);

      const pageSize = 200;
      let offset = 0;
      let total = 0;
      const allItems: MarketplaceItem[] = [];

      console.log('[PublicShowcase] 📤 Calling tradingApi.getMarketplace with requesterId=%s, limit=%d, offset=%d', requesterId, pageSize, offset);

      do {
        const response = await tradingApi.getMarketplace({
          userId: requesterId,
          limit: pageSize,
          offset,
        });

        console.log('[PublicShowcase] 📥 tradingApi.getMarketplace response:', {
          itemsCount: response.items?.length || 0,
          total: response.total || 0,
          offset,
        });

        if (response.items.length === 0) {
          console.log('[PublicShowcase] ℹ️  No more items to fetch');
          break;
        }

        allItems.push(...response.items);
        total = response.total || allItems.length;
        offset += response.items.length;

        console.log('[PublicShowcase] 📊 Progress: collected=%d total=%d', allItems.length, total);
      } while (allItems.length < total);

      const visibleItems = allItems.filter((entry) => ALLOWED_MARKET_STATUSES.includes(entry.status));
      console.log('[PublicShowcase] ✅ Finished fetching. Total items=%d visible=%d', allItems.length, visibleItems.length);
      setEntries(visibleItems);
    } catch (err) {
      console.error('[PublicShowcase] ❌ Error fetching entries:', err instanceof Error ? err.message : String(err));
      if (handleAuthError(err)) return;
      setError(err instanceof Error ? err.message : 'Error al cargar la vitrina');
    } finally {
      setIsLoading(false);
    }
  }, [isActorLoading, requesterId]);

  useEffect(() => {
    void fetchEntries();
  }, [fetchEntries]);

  const sortedEntries = useMemo(() => {
    return [...entries].sort(
      (a, b) => getUpdatedAt(b.updatedAt, b.createdAt) - getUpdatedAt(a.updatedAt, a.createdAt)
    );
  }, [entries]);

  const resolvePulse = (entry: MarketplaceItem): boolean => {
    if (!entry.pulse) return false;
    if (entry.status !== 'ForTrade') return true;

    const optionsCount = Array.isArray(entry.exchangeOptions) ? entry.exchangeOptions.length : 0;
    return optionsCount > 0;
  };

  const getActionLabel = (status: MarketplaceItem['status']) => {
    if (status === 'ForSale') return 'Comprar';
    if (status === 'ForTrade') return 'Intercambiar';
    return 'Ofertar';
  };

  const buildOfferTarget = (entry: MarketplaceItem) => {
    if (entry.type === 'collection') {
      return { userCollectionId: entry.id };
    }
    if (entry.type === 'itemVersion') {
      return { userItemVersionId: entry.id };
    }
    return { userItemId: entry.id };
  };

  const loadDuplicateOptions = useCallback(async () => {
    if (!actorId) return [] as Array<{ userItemId: string; name: string; rarity?: string }>;
    const raw = await inventoryApi.getMyItems(actorId, 1, 500).catch(() => []);
    const list = Array.isArray(raw) ? raw.map(normalizeInventoryCopy) : [];
    const grouped = new Map<string, any[]>();
    list.forEach((row: any) => {
      const itemId = row.itemId;
      if (!itemId) return;
      const key = String(itemId);
      if (!grouped.has(key)) grouped.set(key, []);
      grouped.get(key)?.push(row);
    });
    const options: Array<{ userItemId: string; name: string; rarity?: string }> = [];
    grouped.forEach((rows) => {
      if (rows.length < 2) return;
      const copy = rows[1] || rows[0];
      options.push({
        userItemId: String(copy.id || ''),
        name: copy.item?.name || copy.name || 'Item',
        rarity: copy.item?.rarity || copy.rarity,
      });
    });
    return options;
  }, [actorId]);

  const handleMarketAction = useCallback(async (entry: MarketplaceItem) => {
    if (!actorId) {
      setError('Debes iniciar sesión para enviar solicitudes de mercado.');
      return;
    }

    if (entry.status === 'Trading') {
      setError('Este elemento ya está en transacción y no recibe nuevas ofertas.');
      return;
    }

    setSubmittingOfferId(entry.id);
    setError(null);
    setSuccess(null);

    try {
      if (entry.status === 'ForTrade') {
        const optionsFromMatch = Array.isArray(entry.exchangeOptions)
          ? entry.exchangeOptions.map((opt) => ({ userItemId: opt.userItemId, name: opt.name, rarity: opt.rarity }))
          : [];
        const duplicateOptions = await loadDuplicateOptions();
        const options = entry.perfectMatch && optionsFromMatch.length > 0 ? optionsFromMatch : duplicateOptions;

        setActionOptions(options);
        setSelectedOptionId(options[0]?.userItemId || null);
        setOfferAmount('');
        setActionEntry(entry);
        return;
      }

      if (entry.status === 'ForSale') {
        const askingPrice = Number(entry.askingPrice);
        if (!Number.isFinite(askingPrice) || askingPrice <= 0) {
          setError('Este listado no tiene un precio de venta válido.');
          return;
        }

        await tradingApi.createOffer({
          toUserId: entry.userId,
          ...buildOfferTarget(entry),
          offerType: 'PURCHASE',
          offeredAmount: askingPrice,
          currency: entry.currency || 'USD',
          message: 'Solicitud de compra enviada desde vitrina pública.',
        });

        setSuccess('Solicitud de compra enviada.');
        return;
      }

      const duplicateOptions = await loadDuplicateOptions();
      setActionOptions(duplicateOptions);
      setSelectedOptionId(duplicateOptions[0]?.userItemId || null);
      setOfferAmount(String(Math.max(1, Math.round(Number(entry.templateMarketValue || entry.marketAvgPrice || 1)))));
      setActionEntry(entry);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'No se pudo enviar la solicitud.';
      setError(message);
    } finally {
      setSubmittingOfferId(null);
    }
  }, [actorId, loadDuplicateOptions]);

  const submitPanelAction = useCallback(async () => {
    if (!actionEntry || !actorId) return;

    setSubmittingOfferId(actionEntry.id);
    setError(null);
    setSuccess(null);

    try {
      if (actionEntry.status === 'ForTrade') {
        if (!selectedOptionId) {
          setError('Debes seleccionar un item para intercambio.');
          return;
        }
        await tradingApi.createOffer({
          toUserId: actionEntry.userId,
          ...buildOfferTarget(actionEntry),
          offerType: 'EXCHANGE',
          offeredUserItemIds: [selectedOptionId],
          message: 'Solicitud de intercambio enviada desde vitrina pública web.',
        });
        setSuccess('Solicitud de intercambio enviada.');
      } else if (actionEntry.status === 'ForAuction') {
        const offeredAmount = Number(offerAmount);
        if (!Number.isFinite(offeredAmount) || offeredAmount <= 0) {
          setError('El monto debe ser mayor a 0.');
          return;
        }
        await tradingApi.createOffer({
          toUserId: actionEntry.userId,
          ...buildOfferTarget(actionEntry),
          offerType: 'BID',
          offeredAmount,
          offeredUserItemIds: selectedOptionId ? [selectedOptionId] : undefined,
          currency: actionEntry.currency || 'USD',
          message: 'Oferta de puja enviada desde vitrina pública web.',
        });
        setSuccess('Solicitud de puja enviada.');
      }
      setActionEntry(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
    } finally {
      setSubmittingOfferId(null);
    }
  }, [actionEntry, actorId, offerAmount, selectedOptionId]);

  const rightAside = useMemo(
    () => (
      <span className="inline-flex items-center gap-2 text-[11px] text-muted-foreground">
        <Sparkles className="h-4 w-4 text-accent" />
        {sortedEntries.length ? `${sortedEntries.length} listados` : 'Explora el mercado global'}
      </span>
    ),
    [sortedEntries.length]
  );

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Vitrina publica"
        subtitle="Todos los listados del mercado con matching resaltado."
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

      {success && (
        <div className="mx-4 md:mx-6 rounded-lg border border-accent/40 bg-accent/10 px-4 py-3 text-sm text-foreground/90">
          {success}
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
                collectionCompletion: entry.collectionCompletion,
                collectionMarketValue: entry.collectionMarketValue,
                collectionInventoryValue: entry.collectionInventoryValue,
                currency: entry.currency,
                distanceKm: entry.distanceKm,
                distanceLabel: entry.distanceLabel,
                status: entry.status,
                matchLevel: entry.matchLevel,
                highlight: entry.highlight,
                pulse: resolvePulse(entry),
              };

              const onSelect = () => {
                setInspectorData({
                  kind: 'public-showcase-collection',
                  id: entry.entityId,
                  ownerId: entry.userId,
                  listingType: entry.type,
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
                  pulse: resolvePulse(entry),
                  exchangeOptions: entry.exchangeOptions,
                  chainCandidates: entry.chainCandidates,
                  condition: entry.condition,
                  acquisitionType: entry.acquisitionType,
                  purchasePrice: entry.pricePaid,
                  askingPrice: entry.askingPrice,
                  currency: entry.currency,
                  location: entry.location,
                  storageReference: entry.storageReference,
                  notes: entry.notes,
                  specialCharacteristics: entry.specialCharacteristics,
                  description: entry.description,
                  market: {
                    minPrice: entry.marketMinPrice,
                    averagePrice: entry.marketAvgPrice,
                    maxPrice: entry.marketMaxPrice,
                  },
                  attributes: {
                    publisherName: entry.publisherName,
                    edition: entry.edition,
                    series: entry.series,
                    officialUrl: entry.officialUrl,
                    releaseDate: entry.releaseDate,
                    isLimitedEdition: entry.isLimitedEdition,
                    totalPrintRun: entry.totalPrintRun,
                  },
                });
              };

              return viewMode === 'card' ? (
                <ShowcaseCollectionCard
                  key={entry.id}
                  collection={cardData}
                  onSelect={onSelect}
                  onAction={() => void handleMarketAction(entry)}
                  actionLabel={getActionLabel(entry.status)}
                  actionAccent={!!entry.perfectMatch}
                  actionDisabled={entry.status === 'Trading'}
                  actionLoading={submittingOfferId === entry.id}
                />
              ) : (
                <ShowcaseCollectionList
                  key={entry.id}
                  collection={cardData}
                  onSelect={onSelect}
                  onAction={() => void handleMarketAction(entry)}
                  actionLabel={getActionLabel(entry.status)}
                  actionDisabled={entry.status === 'Trading'}
                  actionLoading={submittingOfferId === entry.id}
                />
              );
            }

            const cardData = {
              id: entry.id,
              entityId: entry.entityId,
              name: entry.name,
              imageUrl: entry.imageUrl,
              condition: entry.condition,
              rarity: entry.rarity,
              templateMarketValue: entry.templateMarketValue ?? entry.marketAvgPrice,
              inventoryValue: entry.inventoryValue ?? entry.currentEstimatedValue,
              currency: entry.currency,
              distanceKm: entry.distanceKm,
              distanceLabel: entry.distanceLabel,
              collectionName: entry.collectionName,
              itemNumber: entry.itemNumber,
              status: entry.status,
              matchLevel: entry.matchLevel,
              highlight: entry.highlight,
              pulse: resolvePulse(entry),
            };

            const onSelect = () => {
              const targetByType =
                entry.type === 'itemVersion'
                  ? { userItemVersionId: entry.id }
                  : { userItemId: entry.id };

              setInspectorData({
                kind: 'public-showcase-item',
                id: entry.entityId,
                ownerId: entry.userId,
                listingType: entry.type,
                ...targetByType,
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
                pulse: resolvePulse(entry),
                exchangeOptions: entry.exchangeOptions,
                chainCandidates: entry.chainCandidates,
                  condition: entry.condition,
                  acquisitionType: entry.acquisitionType,
                  purchasePrice: entry.pricePaid,
                  askingPrice: entry.askingPrice,
                  currency: entry.currency,
                  location: entry.location,
                  storageReference: entry.storageReference,
                  notes: entry.notes,
                  specialCharacteristics: entry.specialCharacteristics,
                  description: entry.description,
                  market: {
                    minPrice: entry.marketMinPrice,
                    averagePrice: entry.marketAvgPrice,
                    maxPrice: entry.marketMaxPrice,
                  },
                  attributes: {
                    publisherName: entry.publisherName,
                    edition: entry.edition,
                    series: entry.series,
                    officialUrl: entry.officialUrl,
                    releaseDate: entry.releaseDate,
                    isLimitedEdition: entry.isLimitedEdition,
                    totalPrintRun: entry.totalPrintRun,
                    subset: entry.subset,
                    isChase: entry.isChase,
                    isPromo: entry.isPromo,
                    isError: entry.isError,
                    versionName: entry.versionName,
                    versionCode: entry.versionCode,
                    colorVariant: entry.colorVariant,
                    finish: entry.finish,
                    serialNumberRange: entry.serialNumberRange,
                    autographDetails: entry.autographDetails,
                    gradingService: entry.gradingService,
                    gradeValue: entry.gradeValue,
                  },
              });
            };

            return viewMode === 'card' ? (
              <ShowcaseItemCard
                key={entry.id}
                item={cardData}
                onSelect={onSelect}
                onAction={() => void handleMarketAction(entry)}
                actionLabel={getActionLabel(entry.status)}
                actionAccent={!!entry.perfectMatch}
                actionDisabled={entry.status === 'Trading'}
                actionLoading={submittingOfferId === entry.id}
              />
            ) : (
              <ShowcaseItemList
                key={entry.id}
                item={cardData}
                onSelect={onSelect}
                onAction={() => void handleMarketAction(entry)}
                actionLabel={getActionLabel(entry.status)}
                actionDisabled={entry.status === 'Trading'}
                actionLoading={submittingOfferId === entry.id}
              />
            );
          })}
        </div>
      )}

      {actionEntry && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <button className="absolute inset-0 bg-black/50" onClick={() => setActionEntry(null)} />
          <div className="relative z-10 w-full max-w-md rounded-xl border border-border bg-card p-4 space-y-3">
            <div className="text-sm font-semibold text-foreground">
              {actionEntry.status === 'ForTrade' ? 'Proponer intercambio' : 'Configurar puja'}
            </div>

            {actionEntry.status === 'ForAuction' && (
              <input
                value={offerAmount}
                onChange={(e) => setOfferAmount(e.target.value)}
                placeholder="Monto"
                className="w-full rounded-md border border-border bg-background px-3 py-2 text-sm"
              />
            )}

            <div className="max-h-56 overflow-auto space-y-2">
              {actionOptions.length === 0 ? (
                <div className="text-xs text-muted-foreground">No hay opciones disponibles.</div>
              ) : (
                actionOptions.map((opt) => (
                  <button
                    key={opt.userItemId}
                    type="button"
                    onClick={() => setSelectedOptionId(opt.userItemId)}
                    className={cn(
                      'w-full text-left rounded-md border px-3 py-2',
                      selectedOptionId === opt.userItemId
                        ? 'border-accent bg-accent/10'
                        : 'border-border bg-background/40'
                    )}
                  >
                    <div className="text-sm font-medium text-foreground">{opt.name}</div>
                    <div className="text-xs text-muted-foreground">{opt.rarity || '—'}</div>
                  </button>
                ))
              )}
            </div>

            <button
              type="button"
              onClick={() => void submitPanelAction()}
              disabled={submittingOfferId === actionEntry.id || actionOptions.length === 0}
              className="w-full rounded-md bg-accent text-accent-foreground px-3 py-2 text-sm font-semibold disabled:opacity-60"
            >
              {submittingOfferId === actionEntry.id ? 'Enviando…' : 'Confirmar'}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
