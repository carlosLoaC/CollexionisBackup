import { ItemCard } from '@/components/features/Item.card';
import { WishlistTrackerButton } from '@/components/features/WishlistTracker.button';
import React from 'react';
import { GestureResponderEvent, StyleProp, StyleSheet, View, ViewStyle } from 'react-native';

type WishlistItemCardProps = {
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

export function WishlistItemCard({ trackerEnabled, onToggleTracker, ...props }: WishlistItemCardProps) {
  return (
    <View style={styles.shell}>
      <ItemCard {...props} nickname={undefined} statusLabel={undefined} owned={false} />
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
