import { WishlistItemCard } from '@/components/features/WishlistItem.card';
import React from 'react';
import { GestureResponderEvent, StyleProp, ViewStyle } from 'react-native';

type WishlistItemVersionCardProps = {
  name: string;
  number?: string | number;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  condition?: string;
  rarity?: string;
  size?: 'md' | 'sm' | 'xs' | 'compact';
  cardWidthOverride?: number;
  imageHeightOverride?: number;
  containerStyle?: StyleProp<ViewStyle>;
  trackerEnabled: boolean;
  onToggleTracker: () => void;
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
};

export function WishlistItemVersionCard(props: WishlistItemVersionCardProps) {
  return <WishlistItemCard {...props} />;
}
