'use client';

import { Themes, UiSemanticThemes } from '@collexionis/lib';
import Image from 'next/image';
import type { CSSProperties } from 'react';

interface CollectionListProps {
  id: string;
  name: string;
  tagName?: string;
  imageUrl?: string;
  manufacturer?: string;
  year?: number;
  copiesCount?: number;
  ownedItemsCount?: number;
  totalItemsCount?: number;
  completionPercentage?: number;
  onSelect?: () => void;
}

export function CollectionList({
  name,
  tagName,
  imageUrl,
  manufacturer,
  year,
  ownedItemsCount = 0,
  totalItemsCount = 0,
  completionPercentage = 0,
  onSelect,
}: CollectionListProps) {
  const uiFallback = UiSemanticThemes.petrolio;
  const baseFallback = Themes.petrolio.tokens;

  const fallbackCompletion =
    totalItemsCount > 0 ? (ownedItemsCount / totalItemsCount) * 100 : 0;
  const effectiveCompletion = completionPercentage ?? fallbackCompletion;

  const progress = Math.round(Math.max(0, Math.min(100, effectiveCompletion || 0)));
  const clampedProgress = Math.max(0, Math.min(100, effectiveCompletion || 0));
  const publisherYear = manufacturer || year
    ? `${manufacturer || ''}${manufacturer && year ? ' · ' : ''}${year || ''}`
    : '—';

  const imageSize = 'clamp(52px, 6vw, 68px)';
  const ringSize = 'clamp(34px, 3.8vw, 40px)';
  const rightBlockWidth = 'clamp(48px, 5.2vw, 62px)';

  const ringSizeNumber = 38;
  const strokeWidth = 3;
  const radius = (ringSizeNumber - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const progressStrokeOffset = circumference - (clampedProgress / 100) * circumference;

  const cardStyle: CSSProperties = {
    backgroundColor: `hsl(var(--cx-ui-list-bg, ${uiFallback.uiListBg}) / 0.85)`,
    borderColor: `hsl(var(--cx-ui-list-border, ${uiFallback.uiListBorder}))`,
    color: `hsl(var(--cx-foreground, ${baseFallback.foreground}))`,
    paddingTop: 'clamp(10px, 1.2vw, 12px)',
    paddingBottom: 'clamp(10px, 1.2vw, 12px)',
    paddingLeft: 'clamp(10px, 1.2vw, 12px)',
    paddingRight: 'clamp(10px, 1.2vw, 12px)',
    gap: 'clamp(10px, 1.1vw, 12px)',
  };

  const imageStyle: CSSProperties = {
    width: imageSize,
    height: imageSize,
    borderColor: `hsl(var(--cx-ui-list-border, ${uiFallback.uiListBorder}) / 0.7)`,
    backgroundColor: `hsl(var(--cx-ui-list-hover, ${uiFallback.uiListHover}) / 0.4)`,
  };

  const rightStyle: CSSProperties = {
    width: rightBlockWidth,
  };

  const ringWrapStyle: CSSProperties = {
    width: ringSize,
    height: ringSize,
  };

  return (
    <div
      onClick={onSelect}
      className="group flex cursor-pointer items-center gap-3 rounded-[10px] border p-3 transition-all duration-200 hover:border-ui-list-border/95"
      style={cardStyle}
    >
      <div className="overflow-hidden rounded-md border" style={imageStyle}>
        {imageUrl ? (
          <Image src={imageUrl} alt={name} width={68} height={68} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-[clamp(9px,0.9vw,10px)] font-semibold tracking-[0.04em]" style={{ color: `hsl(var(--cx-muted-foreground, ${baseFallback.mutedForeground}))` }}>IMG</div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <p className="line-clamp-2 font-serif text-[clamp(13px,1.35vw,14px)] font-semibold leading-tight" style={{ color: `hsl(var(--cx-foreground, ${baseFallback.foreground}))` }}>{name}</p>
        <p className="line-clamp-1 text-[clamp(11px,1.05vw,12px)]" style={{ color: `hsl(var(--cx-ui-badge-accent-text, ${uiFallback.uiBadgeAccentText}))` }}>{tagName || '—'}</p>
        <p className="line-clamp-1 text-[clamp(10px,1vw,11px)]" style={{ color: `hsl(var(--cx-muted-foreground, ${baseFallback.mutedForeground}))` }}>{publisherYear}</p>
      </div>

      <div className="ml-auto flex shrink-0 flex-col items-center justify-center gap-2 text-center" style={rightStyle}>
        <p className="whitespace-nowrap text-[clamp(11px,1.05vw,12px)] font-semibold" style={{ color: `hsl(var(--cx-foreground, ${baseFallback.foreground}))` }}>
          {ownedItemsCount}/{totalItemsCount || '—'}
        </p>
        <div className="relative flex items-center justify-center" style={ringWrapStyle}>
          <svg
            width="100%"
            height="100%"
            viewBox={`0 0 ${ringSizeNumber} ${ringSizeNumber}`}
            className="-rotate-90"
            aria-hidden="true"
          >
            <circle
              cx={ringSizeNumber / 2}
              cy={ringSizeNumber / 2}
              r={radius}
              fill="none"
              stroke={`hsl(var(--cx-ui-progress-track, ${uiFallback.uiProgressTrack}))`}
              strokeWidth={strokeWidth}
            />
            <circle
              cx={ringSizeNumber / 2}
              cy={ringSizeNumber / 2}
              r={radius}
              fill="none"
              stroke={`hsl(var(--cx-ui-progress-start, ${uiFallback.uiProgressStart}))`}
              strokeWidth={strokeWidth}
              strokeLinecap="round"
              strokeDasharray={`${circumference} ${circumference}`}
              strokeDashoffset={progressStrokeOffset}
            />
          </svg>
          <div
            className="absolute flex items-center justify-center rounded-full text-[clamp(9px,0.9vw,10px)] font-bold"
            style={{
              width: 'calc(100% - 10px)',
              height: 'calc(100% - 10px)',
              backgroundColor: `hsl(var(--cx-ui-list-bg, ${uiFallback.uiListBg}) / 0.9)`,
              color: `hsl(var(--cx-ui-progress-start, ${uiFallback.uiProgressStart}))`,
            }}
          >
            {progress}%
          </div>
        </div>
      </div>
    </div>
  );
}
