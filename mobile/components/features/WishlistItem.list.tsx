import { ItemList } from '@/components/features/Item.list';
import { WishlistTrackerButton } from '@/components/features/WishlistTracker.button';
import React from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';

type WishlistItemListProps = {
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

export function WishlistItemList({ trackerEnabled, onToggleTracker, ...props }: WishlistItemListProps) {
  return (
    <View style={styles.shell}>
      <ItemList {...props} nickname={undefined} userStatus="WISHLISTED" statusLabel={undefined} />
      <View style={styles.trackerWrap}>
        <WishlistTrackerButton enabled={trackerEnabled} onPress={onToggleTracker} compact />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: 'relative',
    marginBottom: 2,
  },
  trackerWrap: {
    position: 'absolute',
    right: 8,
    top: 6,
    zIndex: 7,
  },
});
