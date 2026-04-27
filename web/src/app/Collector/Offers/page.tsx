"use client";

import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { tradingApi } from '@collexionis/lib';
import { CheckCircle2, Clock, User, XCircle } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

function normalizeArray(payload: any): any[] {
  if (!payload) return [];
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.items)) return payload.items;
  if (Array.isArray(payload?.results)) return payload.results;
  return [];
}

function normalizeOffer(offer: any) {
  return {
    id: String(offer?.id || ''),
    fromUserId: offer?.fromUserId,
    createdAt: offer?.createdAt,
    status: String(offer?.status || 'PENDING'),
    message: offer?.message,
    listing: offer?.listing,
    userItemId: offer?.userItemId,
  };
}

export default function CollectorOffersPage() {
  const { setInspectorData } = useInspector();
  const { actorId, isLoading: actorLoading } = useActorId();

  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [tab, setTab] = useState<'received' | 'sent'>('received');
  const [received, setReceived] = useState<any[]>([]);
  const [sent, setSent] = useState<any[]>([]);
  const [respondingOfferId, setRespondingOfferId] = useState<string | null>(null);
  const [cancellingOfferId, setCancellingOfferId] = useState<string | null>(null);

  const busy = isInitialLoading || isRefreshing;

  const refresh = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorId) return;
    try {
      if (mode === 'initial') setIsInitialLoading(true);
      else setIsRefreshing(true);
      setError(null);
      const [rawReceived, rawSent] = await Promise.all([
        tradingApi.getOffersReceivedModel(actorId).catch(() => []),
        tradingApi.getMyOffersModel(actorId, 1, 50).catch(() => []),
      ]);
      setReceived(normalizeArray(rawReceived).map(normalizeOffer));
      setSent(normalizeArray(rawSent).map(normalizeOffer));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando ofertas');
      if (mode === 'initial') {
        setReceived([]);
        setSent([]);
      }
    } finally {
      if (mode === 'initial') setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, [actorId]);

  useEffect(() => {
    void refresh('initial');
  }, [refresh]);

  const openInInspector = useCallback(
    (offer: any) => {
      const listing = offer?.listing;
      const userItemId =
        listing?.userItemId || listing?.userCollectionId || listing?.userItemVersionId || offer?.userItemId;
      if (!userItemId) return;

      setInspectorData({
        kind: 'offers',
        userItemId: String(userItemId),
        name: listing?.itemName || listing?.name || offer?.name,
        number: listing?.itemNumber || offer?.itemNumber,
        imageUrl: listing?.imageUrl || offer?.imageUrl,
      });
    },
    [setInspectorData]
  );

  const respond = useCallback(
    async (offerId: string, action: 'ACCEPT' | 'REJECT') => {
      if (!actorId) return;
      setRespondingOfferId(offerId);
      try {
        await tradingApi.respondToOffer(offerId, { status: action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED' });
        await refresh('refresh');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error respondiendo oferta');
      } finally {
        setRespondingOfferId(null);
      }
    },
    [actorId, refresh]
  );

  const cancelSentOffer = useCallback(
    async (offerId: string) => {
      if (!actorId) return;
      setCancellingOfferId(offerId);
      try {
        await tradingApi.cancelOffer(offerId, actorId);
        await refresh('refresh');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'Error cancelando oferta');
      } finally {
        setCancellingOfferId(null);
      }
    },
    [actorId, refresh],
  );

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Ofertas"
        subtitle="Recibidas y enviadas."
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
        <div className="px-4 md:px-6">
          <Tabs value={tab} onValueChange={(v) => setTab(v as any)}>
            <TabsList>
              <TabsTrigger value="received">Recibidas</TabsTrigger>
              <TabsTrigger value="sent">Enviadas</TabsTrigger>
            </TabsList>

            <TabsContent value="received">
              {received.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
                  Aún no tienes ofertas recibidas.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {received.map((offer) => {
                    const id = String(offer?.id);
                    const status = String(offer?.status || 'PENDING');
                    return (
                      <Card
                        key={id}
                        className="bg-background/10 border border-border/25 shadow-none cursor-pointer"
                        onClick={() => openInInspector(offer)}
                      >
                        <div className="p-4 space-y-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2 text-sm font-medium text-foreground/90">
                              <User className="h-4 w-4 text-muted-foreground" />
                              <span>{offer?.fromUserId || 'Usuario'}</span>
                            </div>
                            <div className="text-xs text-muted-foreground flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {offer?.createdAt ? new Date(offer.createdAt).toLocaleDateString() : '—'}
                            </div>
                          </div>

                          {offer?.message ? (
                            <div className="rounded-md border border-border/25 bg-background/10 px-3 py-2 text-sm text-muted-foreground">
                              {offer.message}
                            </div>
                          ) : null}

                          {status === 'PENDING' ? (
                            <div className="flex gap-2">
                              <Button
                                size="sm"
                                className="flex-1 btn-cta"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void respond(id, 'ACCEPT');
                                }}
                                disabled={respondingOfferId === id}
                              >
                                <CheckCircle2 className="h-4 w-4 mr-2" />
                                Aceptar
                              </Button>
                              <Button
                                size="sm"
                                variant="outline"
                                className="flex-1 border-destructive/40 text-destructive hover:bg-destructive/10"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void respond(id, 'REJECT');
                                }}
                                disabled={respondingOfferId === id}
                              >
                                <XCircle className="h-4 w-4 mr-2" />
                                Rechazar
                              </Button>
                            </div>
                          ) : (
                            <div className="text-xs text-muted-foreground">Estado: {status}</div>
                          )}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>

            <TabsContent value="sent">
              {sent.length === 0 ? (
                <div className="mt-4 rounded-xl border border-border/25 bg-background/10 p-6 text-sm text-muted-foreground">
                  Aún no has enviado ofertas.
                </div>
              ) : (
                <div className="mt-4 space-y-3">
                  {sent.map((offer) => {
                    const id = String(offer?.id);
                    const status = String(offer?.status || '—');
                    return (
                      <Card key={id} className="bg-background/10 border border-border/25 shadow-none">
                        <div className="p-4 space-y-2">
                          <div className="flex items-center justify-between gap-3">
                            <div className="text-sm font-medium text-foreground/90">Oferta enviada</div>
                            <div className="text-xs text-muted-foreground">Estado: {status}</div>
                          </div>
                          {offer?.message ? (
                            <div className="rounded-md border border-border/25 bg-background/10 px-3 py-2 text-sm text-muted-foreground">
                              {offer.message}
                            </div>
                          ) : null}

                          {status === 'PENDING' ? (
                            <div className="flex justify-end">
                              <Button
                                size="sm"
                                variant="outline"
                                className="border-destructive/40 text-destructive hover:bg-destructive/10"
                                onClick={() => void cancelSentOffer(id)}
                                disabled={cancellingOfferId === id}
                              >
                                <XCircle className="h-4 w-4 mr-2" />
                                Cancelar
                              </Button>
                            </div>
                          ) : null}
                        </div>
                      </Card>
                    );
                  })}
                </div>
              )}
            </TabsContent>
          </Tabs>
        </div>
      )}
    </section>
  );
}
