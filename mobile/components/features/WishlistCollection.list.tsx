import { CollectionList } from '@/components/features/Collection.list';
import { WishlistTrackerButton } from '@/components/features/WishlistTracker.button';
import React from 'react';
import { GestureResponderEvent, StyleSheet, View } from 'react-native';

type WishlistCollectionListProps = {
  id: string;
  name: string;
  tagName?: string;
  imageUrl?: string;
  manufacturer?: string;
  year?: number;
  density?: 'xs' | 'sm' | 'md' | 'lg';
  trackerEnabled: boolean;
  onToggleTracker: () => void;
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
};

export function WishlistCollectionList({ trackerEnabled, onToggleTracker, ...props }: WishlistCollectionListProps) {
  return (
    <View style={styles.shell}>
      <CollectionList {...props} nickname={undefined} />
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
