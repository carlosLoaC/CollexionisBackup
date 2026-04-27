'use client';

import { ShowcaseItemCard } from '@/components/features';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Card } from '@/components/ui/card';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { inventoryApi, tradingApi } from '@collexionis/lib';
import { Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

export function CollectorHomePanel() {
  const { setInspectorData } = useInspector();
  const { actorId, isLoading: actorLoading } = useActorId();

  const [isLoading, setIsLoading] = useState(true);
  const [collectionsCount, setCollectionsCount] = useState<number>(0);
  const [itemsCount, setItemsCount] = useState<number>(0);
  const [offersReceivedCount, setOffersReceivedCount] = useState<number>(0);
  const [recommendations, setRecommendations] = useState<any[]>([]);

  const refresh = useCallback(async () => {
    if (actorLoading || !actorId) {
      setIsLoading(true);
      return;
    }

    try {
      setIsLoading(true);

      // ✅ FIX: Obtener TODOS los datos con límite alto (500), no solo 1
      const [rawCollections, rawItems, offersReceived, recs] = await Promise.allSettled([
        inventoryApi.getMyCollections(actorId, 1, 500),
        inventoryApi.getMyItems(actorId, 1, 500),
        tradingApi.getOffersReceivedModel(actorId),
        tradingApi.getRecommendations({ userId: actorId, limit: 24, offset: 0 }),
      ]);

      // Seguro procesar respuestas
      const collectionsTotal = rawCollections.status === 'fulfilled'
        ? Number(Array.isArray(rawCollections.value) ? rawCollections.value.length : 0)
        : 0;

      const itemsTotal = rawItems.status === 'fulfilled'
        ? Number(Array.isArray(rawItems.value) ? rawItems.value.length : 0)
        : 0;

      const receivedArray = offersReceived.status === 'fulfilled' ? offersReceived.value || [] : [];

      const recsArray = recs.status === 'fulfilled' && recs.value
        ? (Array.isArray(recs.value?.items) ? recs.value.items : [])
        : [];

      setCollectionsCount(Number.isFinite(collectionsTotal) ? collectionsTotal : 0);
      setItemsCount(Number.isFinite(itemsTotal) ? itemsTotal : 0);
      setOffersReceivedCount(Array.isArray(receivedArray) ? receivedArray.length : 0);
      setRecommendations(recsArray);
    } catch (e) {
      console.error('Error loading collector home:', e);
      // No mostrar error, mantener valores por defecto y reintentar silenciosamente
    } finally {
      setIsLoading(false);
    }
  }, [actorId, actorLoading]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  // Mostrar loader mientras se autentica o carga
  if (actorLoading || isLoading) {
    return (
      <section className="space-y-6 pb-10">
        <ExplorerHeader
          title="Inicio"
          subtitle="Tu centro: inventario, actividad y oportunidades."
          showChecklist={false}
        />
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-12 flex items-center justify-center min-h-[400px]">
          <BrandedLoader size="md" />
        </div>
      </section>
    );
  }

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Inicio"
        subtitle="Tu centro: inventario, actividad y oportunidades."
        showChecklist={false}
        rightAside={
          <span className="inline-flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-accent" />
            <span>Beta Collector</span>
          </span>
        }
      />

      <div className="px-4 md:px-6 grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="bg-background/10 border border-border/25 shadow-none">
          <div className="p-5">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Inventario</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{collectionsCount}</div>
            <div className="text-sm text-muted-foreground">colecciones registradas</div>
          </div>
        </Card>

        <Card className="bg-background/10 border border-border/25 shadow-none">
          <div className="p-5">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Ítems</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{itemsCount}</div>
            <div className="text-sm text-muted-foreground">copias en inventario</div>
          </div>
        </Card>

        <Card className="bg-background/10 border border-border/25 shadow-none">
          <div className="p-5">
            <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wide">Ofertas</div>
            <div className="mt-2 text-2xl font-semibold text-foreground">{offersReceivedCount}</div>
            <div className="text-sm text-muted-foreground">recibidas</div>
          </div>
        </Card>
      </div>

      <div className="space-y-4">
        <div className="px-4 md:px-6">
          <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wide">
            Oportunidades
          </h3>
        </div>

        {recommendations.length === 0 ? (
          <div className="mx-4 md:mx-6 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
            Aún no hay recomendaciones personalizadas. Explora la vitrina pública para comenzar.
          </div>
        ) : (
          <div className="px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {recommendations.slice(0, 12).map((item: any) => (
              <ShowcaseItemCard
                key={item.id}
                item={{
                  id: item.id,
                  entityId: item.entityId,
                  name: item.name,
                  imageUrl: item.imageUrl,
                  collectionName: item.collectionName,
                  itemNumber: item.itemNumber,
                  status: item.status,
                  matchLevel: item.matchLevel,
                  highlight: item.highlight,
                  pulse: item.pulse,
                }}
                onSelect={() =>
                  setInspectorData({
                    kind: 'public-showcase-item',
                    id: item.entityId,
                    userItemId: item.id,
                    name: item.name,
                    number: item.itemNumber,
                    imageUrl: item.imageUrl,
                    collection: {
                      id: item.entityId,
                      name: item.collectionName || 'Coleccion',
                    },
                    marketType: item.status,
                    matchLevel: item.matchLevel,
                    highlight: item.highlight,
                    pulse: item.pulse,
                    exchangeOptions: item.exchangeOptions,
                    chainCandidates: item.chainCandidates,
                  })
                }
              />
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
