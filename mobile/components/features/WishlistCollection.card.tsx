import { CollectionCard } from '@/components/features/Collection.card';
import { WishlistTrackerButton } from '@/components/features/WishlistTracker.button';
import React from 'react';
import { GestureResponderEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type WishlistCollectionCardProps = {
  name: string;
  tagName?: string;
  imageUrl?: string;
  manufacturer?: string;
  year?: number;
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

export function WishlistCollectionCard({
  trackerEnabled,
  onToggleTracker,
  ...props
}: WishlistCollectionCardProps) {
  return (
    <View style={styles.shell}>
      <CollectionCard {...props} nickname={undefined} statusLabel={undefined} />
      <View style={styles.trackerWrap}>
        <WishlistTrackerButton enabled={trackerEnabled} onPress={onToggleTracker} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    position: 'relative',
  },
  trackerWrap: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    zIndex: 7,
  },
});
