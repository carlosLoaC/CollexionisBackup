'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { cn } from '@/utils/utils';
import { Bookmark, Sparkles } from 'lucide-react';
import Image from 'next/image';
import type { ShowcaseCollectionCardData } from './ShowcaseCollection.card';

export interface ShowcaseCollectionListProps {
  collection: ShowcaseCollectionCardData;
  onSelect?: () => void;
  onAction?: () => void;
  actionLabel?: string;
  actionDisabled?: boolean;
  actionLoading?: boolean;
}

const statusLabel = (status: ShowcaseCollectionCardData['status']) => {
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

const auraClasses = (highlight?: ShowcaseCollectionCardData['highlight'], pulse?: boolean) => {
  if (highlight === 'gold') return cn('match-aura-gold', pulse && 'match-aura-pulse-gold');
  if (highlight === 'orange') {
    if (pulse) return cn('match-aura-orange match-aura-pulse-orange');
    return 'match-border-orange';
  }
  return '';
};

export function ShowcaseCollectionList({
  collection,
  onSelect,
  onAction,
  actionLabel,
  actionDisabled,
  actionLoading,
}: ShowcaseCollectionListProps) {
  const distanceText = Number.isFinite(Number(collection.distanceKm))
    ? `${Number(collection.distanceKm).toFixed(1)} km`
    : collection.distanceLabel || 'Distancia N/D';

  const matchBadge =
    collection.matchLevel && collection.matchLevel !== 'none' ? (
      <Badge variant="secondary" className="gap-1">
        <Sparkles className="h-3 w-3" />
        {collection.matchLevel === 'mutual'
          ? 'Match'
          : collection.matchLevel === 'needs'
            ? 'Necesitas'
            : 'Cadena'}
      </Badge>
    ) : null;

  return (
    <button
      type="button"
      onClick={onSelect}
      className={cn(
        'relative isolate w-full flex items-center gap-4 rounded-xl border border-border/30 bg-card/30 px-4 py-3 text-left transition hover:border-border/60',
      )}
    >
      {collection.highlight && collection.highlight !== 'none' ? (
        <span
          aria-hidden="true"
          className={cn('pointer-events-none absolute inset-0 rounded-xl block z-0', auraClasses(collection.highlight, collection.pulse))}
        />
      ) : null}
      <div className="relative z-10 h-16 w-16 shrink-0 overflow-hidden rounded-lg bg-background/40">
        {collection.imageUrl ? (
          <Image
            src={collection.imageUrl}
            alt={collection.name}
            fill
            sizes="64px"
            className="object-cover"
          />
        ) : null}
      </div>
    <div className="relative z-10 min-w-0 flex-1">
        <div className="text-sm font-semibold text-foreground line-clamp-1">{collection.name}</div>
        <div className="text-xs text-muted-foreground line-clamp-1">
          {collection.collectionTagName || 'Sin tag'}
        </div>
		<div className="text-[11px] text-muted-foreground/80 line-clamp-1">{distanceText}</div>
      </div>
    <div className="relative z-10 flex items-center gap-2">
        <Badge variant="outline" className="gap-1 bg-background/70">
          <Bookmark className="h-3.5 w-3.5" />
          {statusLabel(collection.status)}
        </Badge>
        {matchBadge}
        {onAction && actionLabel ? (
          <Button
            size="sm"
            variant="outline"
            disabled={actionDisabled || actionLoading}
            onClick={(e) => {
              e.stopPropagation();
              onAction();
            }}
            className="h-9 min-w-[120px]"
          >
            {actionLoading ? 'Procesando…' : actionLabel}
          </Button>
        ) : null}
      </div>
    </button>
  );
}
