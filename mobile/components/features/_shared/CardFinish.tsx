import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Colors, withAlpha } from '@/constants/globals';
import React from 'react';
import { StyleSheet, View } from 'react-native';

export type CardFinishVariant = 'card' | 'row';

interface CardFinishProps {
  /** 'card' = full premium treatment for showcase/library cards.
   *  'row' = lighter treatment for list rows. */
  variant?: CardFinishVariant;
  /** Inset (in px) for the top glint hairline horizontally. */
  glintInset?: number;
}

/**
 * Premium depth overlay shared by cards and list rows.
 *
 * Stacks (in order, bottom-up):
 *  1. Top catchlight — soft ivory glow on the top edge (museum light).
 *  2. Top glint — single hairline of pure ivory at y=0 (polished rim).
 *  3. Bottom vignette — soft obsidian gradient at the base (anchors weight).
 *
 * All layers are `pointerEvents="none"`. Place this *after* the background
 * gradients and *before* the actual content of the card/row.
 */
export const CardFinish: React.FC<CardFinishProps> = ({ variant = 'card', glintInset = 14 }) => {
  const isRow = variant === 'row';
  const topGlowOpacity = isRow ? 0.05 : 0.09;
  const glintOpacity = isRow ? 0.16 : 0.22;
  const bottomShadeOpacity = isRow ? 0.14 : 0.22;
  const topGlowEnd = isRow ? 0.32 : 0.18;
  const bottomShadeStart = isRow ? 0.7 : 0.85;

  return (
    <>
      <LinearGradient
        colors={[withAlpha(Colors.petrolio.ivoryWhite, topGlowOpacity), 'transparent']}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: topGlowEnd }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />
      <View
        style={[
          styles.glint,
          {
            left: glintInset,
            right: glintInset,
            backgroundColor: withAlpha(Colors.petrolio.ivoryWhite, glintOpacity),
          },
        ]}
        pointerEvents="none"
      />
      <LinearGradient
        colors={['transparent', withAlpha(Colors.petrolio.obsidianBlack, bottomShadeOpacity)]}
        start={{ x: 0.5, y: bottomShadeStart }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      />
    </>
  );
};

const styles = StyleSheet.create({
  glint: {
    position: 'absolute',
    top: 0,
    height: StyleSheet.hairlineWidth,
  },
});
