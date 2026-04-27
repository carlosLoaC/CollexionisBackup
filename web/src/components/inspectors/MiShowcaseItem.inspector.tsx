'use client';

import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { ShowcaseChainCandidate, ShowcaseExchangeOption } from '@/contexts/InspectorContext';
import { Gavel, Shuffle, Sparkles, Tag } from 'lucide-react';
import Image from 'next/image';

interface MiShowcaseItemInspectorProps {
  name?: string;
  imageUrl?: string;
  collectionName?: string;
  itemNumber?: string;
  status?: 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';
  matchLevel?: 'none' | 'needs' | 'mutual' | 'chain';
  exchangeOptions?: ShowcaseExchangeOption[];
  chainCandidates?: ShowcaseChainCandidate[];
}

const statusLabel = (status?: MiShowcaseItemInspectorProps['status']) => {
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

const statusIcon = (status?: MiShowcaseItemInspectorProps['status']) => {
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

export function MiShowcaseItemInspector({
  name,
  imageUrl,
  collectionName,
  itemNumber,
  status,
  matchLevel,
  exchangeOptions = [],
  chainCandidates = [],
}: MiShowcaseItemInspectorProps) {
  return (
    <div className="space-y-4 p-4">
      <Card className="border-border/30 bg-card/40">
        <CardHeader className="space-y-2">
          <CardTitle className="text-sm font-semibold">Mi vitrina · Item</CardTitle>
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
              <div key={option.userItemId} className="flex items-center gap-3 rounded-lg border border-border/20 bg-background/30 p-2">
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
              </div>
            ))
          )}
        </CardContent>
      </Card>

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
