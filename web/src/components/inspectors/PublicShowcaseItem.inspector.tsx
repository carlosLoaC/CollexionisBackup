'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { ShowcaseChainCandidate, ShowcaseExchangeOption } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { tradingApi } from '@collexionis/lib';
import { Gavel, Shuffle, Sparkles, Tag } from 'lucide-react';
import Image from 'next/image';
import { useMemo, useState } from 'react';

interface PublicShowcaseItemInspectorProps {
  ownerId?: string;
  listingId?: string;
  listingType?: 'collection' | 'item' | 'itemVersion';
  askingPrice?: number;
  purchasePrice?: number;
  currency?: string;
  condition?: string;
  acquisitionType?: string;
  location?: string;
  storageReference?: string;
  notes?: string;
  specialCharacteristics?: string;
  description?: string;
  marketMinPrice?: number;
  marketAvgPrice?: number;
  marketMaxPrice?: number;
  attributes?: Record<string, unknown>;
  name?: string;
  imageUrl?: string;
  collectionName?: string;
  itemNumber?: string;
  status?: 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';
  matchLevel?: 'none' | 'needs' | 'mutual' | 'chain';
  exchangeOptions?: ShowcaseExchangeOption[];
  chainCandidates?: ShowcaseChainCandidate[];
}

const statusLabel = (status?: PublicShowcaseItemInspectorProps['status']) => {
  switch (status) {
    case 'ForSale':
      return 'Venta';
    case 'ForTrade':
      return 'Intercambio';
    case 'ForAuction':
      return 'Puja';
    default:
      return 'Mercado';
  }
};

const statusIcon = (status?: PublicShowcaseItemInspectorProps['status']) => {
  switch (status) {
    case 'ForSale':
      return <Tag className="h-3.5 w-3.5" />;
    case 'ForTrade':
      return <Shuffle className="h-3.5 w-3.5" />;
    case 'ForAuction':
      return <Gavel className="h-3.5 w-3.5" />;
    default:
      return null;
  }
};

export function PublicShowcaseItemInspector({
  ownerId,
  listingId,
  listingType,
  askingPrice,
  purchasePrice,
  currency,
  condition,
  acquisitionType,
  location,
  storageReference,
  notes,
  specialCharacteristics,
  description,
  marketMinPrice,
  marketAvgPrice,
  marketMaxPrice,
  attributes,
  name,
  imageUrl,
  collectionName,
  itemNumber,
  status,
  matchLevel,
  exchangeOptions = [],
  chainCandidates = [],
}: PublicShowcaseItemInspectorProps) {
  const { actorId, authUserId } = useActorId();
  const requesterId = actorId || authUserId;

  const [selectedExchangeId, setSelectedExchangeId] = useState<string>('');
  const [bidAmount, setBidAmount] = useState<string>('1');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const canExchange = exchangeOptions.length > 0;
  const displayCurrency = currency || 'USD';

  const formatMoney = (value?: number) => {
    if (!Number.isFinite(Number(value)) || Number(value) <= 0) return 'N/D';
    return new Intl.NumberFormat('es-CO', {
      style: 'currency',
      currency: displayCurrency,
      maximumFractionDigits: 2,
    }).format(Number(value));
  };

  const selectedOrDefaultExchange = useMemo(() => {
    if (!canExchange) return '';
    if (selectedExchangeId) return selectedExchangeId;
    return exchangeOptions[0]?.userItemId || '';
  }, [canExchange, exchangeOptions, selectedExchangeId]);

  const submitOffer = async (params: {
    offerType: 'PURCHASE' | 'BID' | 'EXCHANGE';
    offeredAmount?: number;
    offeredUserItemIds?: string[];
    message: string;
  }) => {
    if (!requesterId) {
      setError('Debes iniciar sesión para operar en el mercado.');
      return;
    }
    if (!listingId) {
      setError('No se pudo resolver el listado para esta acción.');
      return;
    }
    if (!ownerId) {
      setError('No se pudo resolver el dueño del listado. Recarga la vitrina e inténtalo de nuevo.');
      return;
    }

    const targetPayload =
      listingType === 'itemVersion'
        ? { userItemVersionId: listingId }
        : { userItemId: listingId };

    try {
      setIsSubmitting(true);
      setError(null);
      setFeedback(null);
      await tradingApi.createOffer({
        toUserId: ownerId,
        ...targetPayload,
        offerType: params.offerType,
        offeredAmount: params.offeredAmount,
        offeredUserItemIds: params.offeredUserItemIds,
        currency: currency || 'USD',
        message: params.message,
      });
      setFeedback('Solicitud enviada correctamente.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo enviar la solicitud.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleBuy = async () => {
    const salePrice = Number(askingPrice);
    if (!Number.isFinite(salePrice) || salePrice <= 0) {
      setError('Este listado no tiene un precio de venta válido.');
      return;
    }

    await submitOffer({
      offerType: 'PURCHASE',
      offeredAmount: salePrice,
      message: 'Solicitud de compra enviada desde inspector.',
    });
  };

  const handleBid = async () => {
    const offeredAmount = Number(bidAmount);
    if (!Number.isFinite(offeredAmount) || offeredAmount <= 0) {
      setError('El monto de puja debe ser mayor a 0.');
      return;
    }
    await submitOffer({
      offerType: 'BID',
      offeredAmount,
      message: 'Puja enviada desde inspector.',
    });
  };

  const handleExchange = async () => {
    if (!selectedOrDefaultExchange) {
      setError('Selecciona una copia para intercambiar.');
      return;
    }
    await submitOffer({
      offerType: 'EXCHANGE',
      offeredUserItemIds: [selectedOrDefaultExchange],
      message: 'Solicitud de intercambio enviada desde inspector.',
    });
  };

  const detailRows: Array<{ label: string; value: unknown }> = [
    { label: 'Condición', value: condition },
    { label: 'Tipo de consecución', value: acquisitionType },
    { label: 'Precio pagado', value: formatMoney(purchasePrice) },
    { label: 'Ubicación', value: location },
    { label: 'Referencia almacenamiento', value: storageReference },
    { label: 'Descripción', value: description },
    { label: 'Características especiales', value: specialCharacteristics },
    { label: 'Notas', value: notes },
  ];

  const extraRows = Object.entries(attributes || {}).map(([key, value]) => ({
    label: key,
    value,
  }));

  return (
    <div className="space-y-4 p-4">
      <Card className="border-border/30 bg-card/40">
        <CardHeader className="pb-2">
          <div className="flex items-center justify-between">
            <CardTitle className="text-sm font-semibold">Acción principal</CardTitle>
            {status && (
              <Badge variant="outline" className="gap-1">
                {statusIcon(status)}
                {statusLabel(status)}
              </Badge>
            )}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {status === 'ForSale' && (
            <div className="rounded-lg border border-border/20 bg-background/30 p-3">
              <div className="text-xs text-muted-foreground">Precio de venta</div>
              <div className="text-sm font-semibold text-foreground">{formatMoney(askingPrice)}</div>
            </div>
          )}

          {status === 'ForAuction' && (
            <div className="rounded-lg border border-border/20 bg-background/30 p-3">
              <div className="text-xs text-muted-foreground">Referencia de venta</div>
              <div className="text-sm font-semibold text-foreground">{formatMoney(askingPrice)}</div>
            </div>
          )}

          {status === 'ForTrade' && canExchange ? (
            <Button
              type="button"
              size="sm"
              className="w-full btn-cta"
              disabled={isSubmitting}
              onClick={() => void handleExchange()}
            >
              {isSubmitting ? 'Procesando...' : 'Enviar Intercambio'}
            </Button>
          ) : null}

          {status === 'ForSale' ? (
            <Button type="button" size="sm" className="w-full btn-cta" disabled={isSubmitting} onClick={() => void handleBuy()}>
              {isSubmitting ? 'Procesando...' : 'Confirmar Compra'}
            </Button>
          ) : null}

          {status === 'ForAuction' ? (
            <div className="space-y-2">
              <Input
                value={bidAmount}
                onChange={(event) => setBidAmount(event.target.value)}
                inputMode="decimal"
                placeholder="Monto mínimo de puja"
              />
              <Button type="button" size="sm" className="w-full btn-cta" disabled={isSubmitting} onClick={() => void handleBid()}>
                {isSubmitting ? 'Procesando...' : 'Confirmar Puja'}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card className="border-border/30 bg-card/40">
        <CardHeader className="space-y-2">
          <CardTitle className="text-sm font-semibold">Vitrina publica · Item</CardTitle>
          <div className="flex items-center gap-2">
            <Badge variant="outline" className="gap-1">
              {statusIcon(status)}
              {statusLabel(status)}
            </Badge>
            {matchLevel && matchLevel !== 'none' ? (
              <Badge variant="secondary" className="gap-1">
                <Sparkles className="h-3 w-3" />
                {matchLevel === 'mutual' ? 'Match' : matchLevel === 'needs' ? 'Necesitas' : 'Cadena'}
              </Badge>
            ) : null}
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {imageUrl ? (
            <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-background/40">
              <Image src={imageUrl} alt={name || 'Item'} fill sizes="280px" className="object-cover" />
            </div>
          ) : null}
          <div>
            <div className="text-sm font-semibold text-foreground">{name || 'Item sin nombre'}</div>
            <div className="text-xs text-muted-foreground">
              {collectionName || 'Coleccion sin nombre'}
              {itemNumber ? ` · #${itemNumber}` : ''}
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/30 bg-card/40">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Opciones de intercambio</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {exchangeOptions.length === 0 ? (
            <div className="text-xs text-muted-foreground">No hay opciones directas disponibles.</div>
          ) : (
            exchangeOptions.map((option) => (
              <label
                key={option.userItemId}
                className="flex cursor-pointer items-center gap-3 rounded-lg border border-border/20 bg-background/30 p-2"
              >
                <input
                  type="radio"
                  name="exchange-option-item"
                  className="h-4 w-4"
                  checked={selectedOrDefaultExchange === option.userItemId}
                  onChange={() => setSelectedExchangeId(option.userItemId)}
                />
                <div className="relative h-10 w-10 overflow-hidden rounded bg-background/40">
                  {option.imageUrl ? (
                    <Image src={option.imageUrl} alt={option.name} fill sizes="40px" className="object-cover" />
                  ) : null}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-foreground line-clamp-1">{option.name}</div>
                  <div className="text-[11px] text-muted-foreground line-clamp-1">
                    {option.collectionName || 'Coleccion'}
                    {option.itemNumber ? ` · #${option.itemNumber}` : ''}
                  </div>
                </div>
              </label>
            ))
          )}

          {status === 'ForTrade' ? <div className="text-[11px] text-muted-foreground">Selecciona la copia y usa el botón principal arriba.</div> : null}
        </CardContent>
      </Card>

      <Card className="border-border/30 bg-card/40">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Mercado</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-1 gap-2 text-xs md:grid-cols-2">
          <div className="rounded border border-border/20 bg-background/30 p-2">
            <div className="text-muted-foreground">Precio venta</div>
            <div className="font-semibold text-foreground">{formatMoney(askingPrice)}</div>
          </div>
          <div className="rounded border border-border/20 bg-background/30 p-2">
            <div className="text-muted-foreground">Mínimo</div>
            <div className="font-semibold text-foreground">{formatMoney(marketMinPrice)}</div>
          </div>
          <div className="rounded border border-border/20 bg-background/30 p-2">
            <div className="text-muted-foreground">Promedio</div>
            <div className="font-semibold text-foreground">{formatMoney(marketAvgPrice)}</div>
          </div>
          <div className="rounded border border-border/20 bg-background/30 p-2">
            <div className="text-muted-foreground">Máximo</div>
            <div className="font-semibold text-foreground">{formatMoney(marketMaxPrice)}</div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-border/30 bg-card/40">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Ficha completa</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs">
          {[...detailRows, ...extraRows].map((row) => {
            const hasValue = row.value !== undefined && row.value !== null && String(row.value).trim() !== '';
            if (!hasValue) return null;
            return (
              <div key={`${row.label}-${String(row.value)}`} className="rounded border border-border/20 bg-background/30 p-2">
                <div className="text-muted-foreground">{row.label}</div>
                <div className="font-medium text-foreground break-words">{String(row.value)}</div>
              </div>
            );
          })}
        </CardContent>
      </Card>

      {feedback ? <div className="rounded-md border border-accent/30 bg-accent/10 px-3 py-2 text-xs text-foreground">{feedback}</div> : null}
      {error ? <div className="rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive">{error}</div> : null}

      <Card className="border-border/30 bg-card/40">
        <CardHeader>
          <CardTitle className="text-sm font-semibold">Cadena de favores</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2">
          {chainCandidates.length === 0 ? (
            <div className="text-xs text-muted-foreground">No hay cadenas sugeridas por ahora.</div>
          ) : (
            chainCandidates.map((candidate) => (
              <div key={candidate.viaListingId} className="rounded-lg border border-border/20 bg-background/30 p-2 text-xs text-muted-foreground">
                Intermediario {candidate.viaOwnerId} con entidad {candidate.viaEntityId}.
              </div>
            ))
          )}
        </CardContent>
      </Card>
    </div>
  );
}
