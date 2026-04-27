import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { BlurView } from 'expo-blur';
import { useMemo, type ReactNode } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';

/**
 * GlassSurface — the premium glass pill used across the app (header chips,
 * notification bell, floating search bar, HUD overlays).
 *
 * Design principles (German engineer × Japanese designer):
 *  - One visual language for every "floating" element so the app feels
 *    carved from a single material. Chips, bells and search all share the
 *    same stack.
 *  - Theme-aware tinting: the tint color is drawn from the active palette,
 *    so the same component is green on petrolio, purple on amatista, etc.
 *    without ever being re-skinned by hand.
 *  - Legible under any background: a faint vertical gradient darkens the
 *    bottom edge for contrast while the top line catches light.
 *  - Cheap: a single BlurView + two Views. Works on mid-range Android.
 *
 *  Structure (back → front):
 *   1. BlurView (real glass on iOS; theme-aware scrim fallback elsewhere).
 *   2. Color scrim: palette tint → darker bottom edge.
 *   3. Hairline top highlight (1px) + border, both palette-tinted.
 *   4. children (text, icons, etc.).
 */
export function GlassSurface({
  children,
  intensity = 40,
  style,
  tint,
  radius = 999,
  borderWidth = 1,
  // `accent` drives the tint: the pill mixes in a sliver of the active
  // theme color so each theme reads as its own premium glass.
  accent,
}: {
  children: ReactNode;
  intensity?: number;
  style?: ViewStyle | ViewStyle[];
  tint?: 'light' | 'dark' | 'default' | 'systemChromeMaterialDark';
  radius?: number;
  borderWidth?: number;
  accent?: 'primary' | 'accentGold' | 'neutral';
}) {
  const palette = useThemePalette();
  const accentColor = useMemo(() => {
    if (accent === 'accentGold') return palette.accentGold;
    if (accent === 'neutral') return palette.ivoryWhite;
    return palette.primary;
  }, [accent, palette.accentGold, palette.ivoryWhite, palette.primary]);

  // Base tint: slateNavy (palette hsl) — never pure black, so the
  // surface reads as cold crystal instead of plastic. On Android
  // BlurView is unreliable, so the palette wash carries the look.
  const baseTintAlpha = Platform.OS === 'ios' ? 0.3 : 0.55;
  const accentWashAlpha = 0.2;

  return (
    <View style={[{ borderRadius: radius, overflow: 'hidden' }, style]}>
      <BlurView
        intensity={intensity}
        tint={tint ?? 'dark'}
        style={StyleSheet.absoluteFillObject}
      />
      {/* Palette tint base — slateNavy, not black. Feels like cold crystal. */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          { backgroundColor: withAlpha(palette.slateNavy, baseTintAlpha) },
        ]}
      />
      {/* Accent wash — ~20% of the active theme color so petrolio reads
          emerald, amatista reads amethyst, etc. for free on theme switch. */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          { backgroundColor: withAlpha(accentColor, accentWashAlpha) },
        ]}
      />
      {/* Hairline top highlight: catches light across the curve */}
      <View
        pointerEvents="none"
        style={[
          styles.topHighlight,
          { backgroundColor: withAlpha(palette.ivoryWhite, 0.28) },
        ]}
      />
      {/* Outer border ring */}
      <View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          {
            borderRadius: radius,
            borderWidth,
            borderColor: withAlpha(accentColor, 0.45),
          },
        ]}
      />
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  topHighlight: {
    position: 'absolute',
    top: 0,
    left: '14%',
    right: '14%',
    height: StyleSheet.hairlineWidth * 2,
  },
});
