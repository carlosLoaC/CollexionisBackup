import { WishlistItemList } from '@/components/features/WishlistItem.list';
import React from 'react';
import { GestureResponderEvent } from 'react-native';

type WishlistItemVersionListProps = {
  id: string;
  name?: string;
  number?: string | number;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  condition?: string;
  rarity?: string;
  density?: 'xs' | 'sm' | 'md' | 'lg';
  trackerEnabled: boolean;
  onToggleTracker: () => void;
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
};

export function WishlistItemVersionList(props: WishlistItemVersionListProps) {
  return <WishlistItemList {...props} />;
}
