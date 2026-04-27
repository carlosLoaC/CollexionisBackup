'use client';

import { Button } from '@/components/ui/button';
import { formatItemNumber, getRarityConfig, Themes, UiSemanticThemes } from '@collexionis/lib';
import { Check, Plus } from 'lucide-react';
import Image from 'next/image';
import type { CSSProperties, ReactNode } from 'react';

export interface ItemListProps {
  id: string;
  number?: string;
  name?: string;
  imageUrl?: string;
  rarity?: string;
  userStatus?: 'NONE' | 'OWNED' | 'MULTIPLE' | 'WISHLISTED';
  userCopies?: number;
  onSelect?: (id: string) => void;
  onAdd?: (id: string) => void;
  actionLabel?: string;
  actionIcon?: ReactNode;
  actionDisabled?: boolean;
  /** Active: full color | Inactive: grayscale. Default: true (active) */
  isActive?: boolean;
}

export function ItemList({
  id,
  number,
  name,
  imageUrl,
  rarity,
  userStatus = 'NONE',
  userCopies = 0,
  onSelect,
  onAdd,
  actionLabel,
  actionIcon,
  actionDisabled = false,
  isActive = undefined,
}: ItemListProps) {
  const base = Themes.petrolio.tokens;
  const ui = UiSemanticThemes.petrolio;

  const tokenVars: CSSProperties = {
    ['--cx-ui-list-bg' as string]: ui.uiListBg,
    ['--cx-ui-list-hover' as string]: ui.uiListHover,
    ['--cx-ui-list-border' as string]: ui.uiListBorder,
    ['--cx-ui-list-chip-bg' as string]: ui.uiListChipBg,
    ['--cx-ui-list-chip-text' as string]: ui.uiListChipText,
    ['--cx-ui-title' as string]: base.foreground,
    ['--cx-ui-meta' as string]: base.mutedForeground,
    ['--cx-ui-button-bg' as string]: ui.uiListHover,
    ['--cx-ui-button-hover' as string]: ui.uiListChipBg,
    ['--cx-ui-button-border' as string]: ui.uiListBorder,
  };

  const rarityConfig = rarity ? getRarityConfig(rarity) : null;
  const formattedNumber = number ? formatItemNumber(number) : null;
  // Derive isActive from userStatus if not explicitly provided
  const shouldBeActive = isActive !== undefined ? isActive : (userStatus === 'OWNED' || userStatus === 'MULTIPLE' || userStatus === 'WISHLISTED');

  return (
    <div
      onClick={() => onSelect?.(id)}
      className={[
        "flex items-center gap-4 p-4 rounded-lg cursor-pointer transition-colors",
        "border border-ui-list-border bg-ui-list-bg/80 hover:bg-ui-list-hover/90",
        !shouldBeActive && "grayscale opacity-75",
      ].join(" ")}
      style={tokenVars}
    >
      {imageUrl && (
        <div className={[
          "w-16 h-16 rounded overflow-hidden relative",
          !shouldBeActive && "grayscale opacity-75"
        ].join(" ")}>
          <Image src={imageUrl} alt={name || 'Item'} fill sizes="64px" className="object-cover" />
        </div>
      )}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 mb-1">
          {formattedNumber && (
            <span className={[
              "text-sm font-mono",
              "text-ui-text-meta"
            ].join(" ")}>#{formattedNumber}</span>
          )}
          <h3 className={[
            "font-medium truncate",
            "text-ui-text-title"
          ].join(" ")}>{name || 'Sin nombre'}</h3>
        </div>
        {rarityConfig && (
          <div className={[
            "text-xs px-2 py-1 rounded w-fit",
            shouldBeActive
              ? rarityConfig.badgeClass
              : "bg-ui-list-chipBg text-ui-list-chipText"
          ].join(" ")}>
            {rarityConfig.label}
          </div>
        )}
      </div>
      <div className="flex items-center gap-2">
        {userStatus !== 'NONE' && (
          <span className={[
            "text-xs font-medium",
            "text-ui-text-meta"
          ].join(" ")}>
            {userStatus === 'OWNED' && `×${userCopies}`}
            {userStatus === 'MULTIPLE' && `×${userCopies}`}
            {userStatus === 'WISHLISTED' && '⭐'}
          </span>
        )}
        <Button
          size="sm"
          variant={userStatus === 'OWNED' || userStatus === 'MULTIPLE' ? 'default' : 'outline'}
          className={[
            "border-ui-button-border bg-ui-button-bg/85 text-ui-text-title hover:bg-ui-button-hover",
            !shouldBeActive ? "opacity-70" : "",
            actionDisabled ? "cursor-not-allowed" : "",
          ].join(" ")}
          onClick={(e) => {
            e.stopPropagation();
            if (actionDisabled) return;
            onAdd?.(id);
          }}
        >
          {actionLabel ? (
            <>
              {actionIcon}
              {actionLabel}
            </>
          ) : userStatus === 'OWNED' || userStatus === 'MULTIPLE' ? (
            <Check className="w-4 h-4" />
          ) : (
            <Plus className="w-4 h-4" />
          )}
        </Button>
      </div>
    </div>
  );
}
