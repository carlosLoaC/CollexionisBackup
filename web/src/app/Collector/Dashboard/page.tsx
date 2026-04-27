"use client";

import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Card } from '@/components/ui/card';
import { inventoryApi, tradingApi } from '@collexionis/lib';
import { getActiveActorId, getUserId } from '@/lib/browser';
import { useCallback, useEffect, useState } from 'react';

export default function CollectorDashboardPage() {
  // IMPORTANT: do NOT memoize this value. Right after sign-in the token can be written
  // after the first render; memoizing would freeze it as null and keep the dashboard in a
  // perpetual loading state.
  const actorId = getActiveActorId() || getUserId();
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [inventory, setInventory] = useState<{ collections: number; items: number }>(
    { collections: 0, items: 0 }
  );
  const [market, setMarket] = useState<any | null>(null);

  const busy = isInitialLoading || isRefreshing;

  const refresh = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorId) {
      // Avoid infinite loading if auth token isn't ready yet.
      if (mode === 'initial') setIsInitialLoading(false);
      setIsRefreshing(false);
      return;
    }
    try {
      if (mode === 'initial') setIsInitialLoading(true);
      else setIsRefreshing(true);
      setError(null);

      const results = await Promise.allSettled([
        inventoryApi.getMyCollections(actorId, 1, 1),
        inventoryApi.getMyItems(actorId, 1, 1),
        tradingApi.getMarketplaceStats(),
      ]);

      const rawCollections = results[0].status === 'fulfilled' ? results[0].value : null;
      const rawItems = results[1].status === 'fulfilled' ? results[1].value : null;
      const marketStats = results[2].status === 'fulfilled' ? results[2].value : null;

      const failures = results.filter((r) => r.status === 'rejected') as PromiseRejectedResult[];
      if (failures.length > 0) {
        const first = failures[0].reason;
        const message = first instanceof Error ? first.message : 'Error cargando el panel';
        setError(message);
      }

      const collectionsTotal = Number(Array.isArray(rawCollections) ? rawCollections.length : 0);
      const itemsTotal = Number(Array.isArray(rawItems) ? rawItems.length : 0);

      setInventory({
        collections: Number.isFinite(collectionsTotal) ? collectionsTotal : 0,
        items: Number.isFinite(itemsTotal) ? itemsTotal : 0,
      });
      setMarket(marketStats);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando el panel');
      if (mode === 'initial') {
        setInventory({ collections: 0, items: 0 });
        setMarket(null);
      }
    } finally {
      if (mode === 'initial') setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, [actorId]);

  useEffect(() => {
    if (!actorId) return;
    void refresh('initial');
  }, [actorId, refresh]);

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Panel"
        subtitle="Métricas del inventario y del mercado."
        showChecklist={false}
      />

      {error && (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {isInitialLoading ? (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      ) : (
        <div className="px-4 md:px-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
          <Card className="bg-background/10 border border-border/25 shadow-none">
            <div className="p-5">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Colecciones</div>
              <div className="mt-2 text-2xl font-semibold text-foreground">{inventory.collections}</div>
              <div className="text-sm text-muted-foreground">registradas</div>
            </div>
          </Card>

          <Card className="bg-background/10 border border-border/25 shadow-none">
            <div className="p-5">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Ítems</div>
              <div className="mt-2 text-2xl font-semibold text-foreground">{inventory.items}</div>
              <div className="text-sm text-muted-foreground">copias</div>
            </div>
          </Card>

          <Card className="bg-background/10 border border-border/25 shadow-none">
            <div className="p-5">
              <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Marketplace</div>
              <div className="mt-2 text-2xl font-semibold text-foreground">{market?.totalItems ?? '—'}</div>
              <div className="text-sm text-muted-foreground">listados</div>
            </div>
          </Card>
        </div>
      )}

      {!isInitialLoading && market ? (
        <div className="px-4 md:px-6 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {[
            { label: 'Necesidades', value: market.needsItemCount },
            { label: 'Match mutuo', value: market.mutualMatchCount },
            { label: 'Venta', value: market.forSaleCount },
            { label: 'Intercambio', value: market.forTradeCount },
            { label: 'Puja', value: market.forAuctionCount },
          ].map((m) => (
            <Card key={m.label} className="bg-background/10 border border-border/25 shadow-none">
              <div className="p-4">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">{m.label}</div>
                <div className="mt-1 text-xl font-semibold text-foreground">{m.value ?? '—'}</div>
              </div>
            </Card>
          ))}
        </div>
      ) : null}

    </section>
  );
}
