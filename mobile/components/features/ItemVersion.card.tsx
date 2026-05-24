import { ItemCard } from '@/components/features/Item.card';
import React from 'react';
import { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';

type ItemVersionCardProps = {
  id?: string;
  /** The version name shown as small uppercase label above the title */
  versionLabel?: string;
  /** Item name used as the card title (standard format) */
  name?: string;
  /** Item number — rendered with the standard 3-digit padded format by Item.card */
  number?: string | number;
  versionCode?: string;
  tagName?: string;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  condition?: string;
  rarity?: string;
  owned?: boolean;
  copiesCount?: number;
  isNew?: boolean;
  newCount?: number;
  isTransitioning?: boolean;
  wishlistBadge?: 'advisor' | 'agent' | null;
  /** @deprecated brushstroke marker is not rendered on item-version cards */
  statusLabel?: string;
  size?: 'md' | 'sm' | 'xs' | 'compact';
  cardWidthOverride?: number;
  imageHeightOverride?: number;
  containerStyle?: StyleProp<ViewStyle>;
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
};

export function ItemVersionCard({
  versionLabel,
  name,
  number,
  versionCode,
  statusLabel,
  ...props
}: ItemVersionCardProps) {
  void versionCode;
  void statusLabel;

  const itemTitle = String(name || '').trim() || 'Item';

  return (
    <ItemCard
      {...props}
      // Title: standard item-card format ("001 - ItemName") rendered by Item.card.
      name={itemTitle}
      number={number}
      // Version name lives as the small uppercase label above the title.
      versionLabel={versionLabel}
      // No brushstroke marker on item-version cards: keep image clean.
      nickname={undefined}
      statusLabel={undefined}
      subtitle={undefined}
      hideVariantsLine
    />
  );
}
