'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { formatItemNumber, tradingApi } from '@collexionis/lib';
import { getActiveActorId, getUserId } from '@/lib/browser';
import { CheckCircle2, Clock, Loader2, MapPin, Package, User, XCircle } from 'lucide-react';
import Image from 'next/image';
import { useCallback, useEffect, useState } from 'react';
// import type { Offer } from '../../../../shared/collexionis-shared';

interface OfferInspectorProps {
  userItemId: string;
  itemName?: string;
  itemNumber?: string;
  itemImageUrl?: string;
}

export function OfferInspector({ userItemId, itemName, itemNumber, itemImageUrl }: OfferInspectorProps) {
  const [offers, setOffers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [respondingOfferId, setRespondingOfferId] = useState<string | null>(null);

  const loadOffers = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const actorId = getActiveActorId() || getUserId();
      if (!actorId) {
        throw new Error('Debes iniciar sesión para ver ofertas');
      }

      const payload = await tradingApi.getOffersReceivedModel(actorId);

      const itemOffers = (payload || []).filter((offer: any) => {
        const listing = offer.listing;
        if (!listing || !userItemId) return true;
        return (
          listing.userItemId === userItemId ||
          listing.userCollectionId === userItemId ||
          listing.userItemVersionId === userItemId
        );
      });

      setOffers(itemOffers);
    } catch (err: any) {
      setError(err.message || 'Error al cargar ofertas');
    } finally {
      setLoading(false);
    }
  }, [userItemId]);

  useEffect(() => {
    loadOffers();
  }, [loadOffers]);

  const handleRespond = async (offerId: string, action: 'ACCEPT' | 'REJECT') => {
    setRespondingOfferId(offerId);
    try {
      const actorId = getActiveActorId() || getUserId();
      if (!actorId) {
        throw new Error('Debes iniciar sesión para responder ofertas');
      }

      await tradingApi.respondToOffer(offerId, { status: action === 'ACCEPT' ? 'ACCEPTED' : 'REJECTED' });
      await loadOffers();
    } catch (err: any) {
      setError(err.message || 'Error al responder');
    } finally {
      setRespondingOfferId(null);
    }
  };

  const getStatusBadge = (status: string) => {
    const statusConfig: Record<string, { label: string; className: string }> = {
      PENDING: { label: 'Pendiente', className: 'bg-background/20 text-foreground/80 border-border/40' },
      ACCEPTED: { label: 'Aceptada', className: 'bg-accent/10 text-foreground border-accent/30' },
      REJECTED: { label: 'Rechazada', className: 'bg-destructive/10 text-destructive border-destructive/30' },
      CANCELLED: { label: 'Cancelada', className: 'bg-muted/20 text-muted-foreground border-border/40' },
    };
    const config = statusConfig[status] || statusConfig.PENDING;
    return (
      <Badge variant="outline" className={config.className}>
        {config.label}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="p-6">
        <div className="rounded-lg border border-destructive/40 bg-destructive/10 text-destructive px-4 py-3 text-sm">
          {error}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {/* Item Info */}
      <div className="p-4 border-b border-border">
        <div className="flex items-center gap-3">
          <div className="relative w-16 h-16 rounded-md overflow-hidden bg-muted flex-shrink-0">
            {itemImageUrl ? (
              <Image src={itemImageUrl} alt={itemName || 'Item'} fill className="object-cover" />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-muted-foreground">
                📦
              </div>
            )}
          </div>
          <div className="flex-1">
            <h3 className="font-semibold text-sm">{itemName || 'Sin nombre'}</h3>
            {itemNumber && <p className="text-xs text-muted-foreground">#{formatItemNumber(itemNumber)}</p>}
          </div>
        </div>
      </div>

      {/* Offers List */}
      <div className="px-4">
        <h4 className="text-sm font-semibold mb-3 flex items-center gap-2">
          <Package className="h-4 w-4" />
          Ofertas Recibidas ({offers.length})
        </h4>

        {offers.length === 0 ? (
          <div className="text-center py-8 text-sm text-muted-foreground">
            No hay ofertas para este item
          </div>
        ) : (
          <div className="space-y-3">
            {offers.map((offer) => (
              <Card key={offer.id} className="p-4">
                <div className="space-y-3">
                  {/* Header */}
                  <div className="flex items-start justify-between">
                    <div className="flex items-center gap-2">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <div>
                        <p className="text-sm font-medium">
                          {offer.fromUserId || 'Usuario'}
                        </p>
                        <p className="text-xs text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          {offer.createdAt ? new Date(offer.createdAt).toLocaleDateString() : 'Fecha desconocida'}
                        </p>
                      </div>
                    </div>
                    {getStatusBadge(offer.status)}
                  </div>

                  {/* Message */}
                  {offer.message && (
                    <p className="text-sm text-muted-foreground bg-muted/50 p-2 rounded-md">
                      {offer.message}
                    </p>
                  )}

                  {/* Meeting Point */}
                  {offer.responseMessage && (
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <MapPin className="h-3 w-3" />
                      <span>{offer.responseMessage}</span>
                    </div>
                  )}

                  {/* Actions */}
                  {offer.status === 'PENDING' && (
                    <div className="flex gap-2 pt-2">
                      <Button
                        size="sm"
                        className="flex-1 btn-cta"
                         onClick={() => handleRespond(offer.id, 'ACCEPT')}
                        disabled={respondingOfferId === offer.id}
                      >
                        {respondingOfferId === offer.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <>
                            <CheckCircle2 className="h-3 w-3 mr-1" />
                            Aceptar
                          </>
                        )}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="flex-1 border-destructive/40 text-destructive hover:bg-destructive/10"
                        onClick={() => handleRespond(offer.id, 'REJECT')}
                        disabled={respondingOfferId === offer.id}
                      >
                        {respondingOfferId === offer.id ? (
                          <Loader2 className="h-3 w-3 animate-spin" />
                        ) : (
                          <>
                            <XCircle className="h-3 w-3 mr-1" />
                            Rechazar
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              </Card>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
