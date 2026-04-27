import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React from 'react';
import { Pressable, StyleSheet, Text } from 'react-native';

type WishlistTrackerButtonProps = {
  enabled: boolean;
  onPress: () => void;
  compact?: boolean;
  disabled?: boolean;
};

export function WishlistTrackerButton({ enabled, onPress, compact = false, disabled = false }: WishlistTrackerButtonProps) {
  const palette = useThemePalette();

  return (
    <Pressable
      style={[
        styles.button,
        compact ? styles.buttonCompact : null,
        {
          backgroundColor: enabled ? withAlpha(palette.collectorAccent, 0.92) : withAlpha(palette.collectorSurfaceSoft, 0.72),
          borderColor: enabled ? withAlpha(palette.collectorAccent, 0.75) : withAlpha(palette.collectorBorderSoft, 0.6),
          opacity: enabled ? 1 : 0.58,
        },
      ]}
      onPress={onPress}
      disabled={disabled}
    >
      <Text style={[styles.text, { color: enabled ? palette.card : palette.ivoryWhite }]}>Tracker ON</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    alignSelf: 'flex-end',
  },
  buttonCompact: {
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  text: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.3,
  },
});
