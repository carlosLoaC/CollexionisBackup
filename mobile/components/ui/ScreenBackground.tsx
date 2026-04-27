import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { StyleSheet, View } from 'react-native';

interface ScreenBackgroundProps {
  screenName: string;
}

/**
 * Standard background component for all screens
 * Features:
 * - Linear gradient base from background to slateNavy
 * - Simulated radial glows with positioned gradients
 * Note: Dev uses LinearGradient only (Expo Go/Fabric compatible)
 *       Production can use SVG RadialGradient for higher fidelity
 */
export function ScreenBackground({ screenName }: ScreenBackgroundProps) {
  const palette = useThemePalette();

  return (
    <View pointerEvents="none" style={styles.background}>
      {/* Base gradient */}
      <LinearGradient
        colors={[palette.background, palette.slateNavy]}
        start={{ x: 0.5, y: 0 }}
        end={{ x: 0.5, y: 1 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Primary glow (top-left) */}
      <LinearGradient
        colors={[
          withAlpha(palette.ivoryWhite, 0.14),
          withAlpha(palette.ivoryWhite, 0),
        ]}
        start={{ x: 0.18, y: 0.12 }}
        end={{ x: 0.6, y: 0.5 }}
        style={StyleSheet.absoluteFill}
      />

      {/* Secondary glow (top-right) */}
      <LinearGradient
        colors={[
          withAlpha(palette.steelGray, 0.12),
          withAlpha(palette.steelGray, 0),
        ]}
        start={{ x: 0.85, y: 0.18 }}
        end={{ x: 0.4, y: 0.6 }}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  background: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 0,
  },
});
