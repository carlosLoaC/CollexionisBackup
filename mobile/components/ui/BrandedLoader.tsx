import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, useWindowDimensions, View } from 'react-native';

export type Size = 'sm' | 'md' | 'lg' | 'overlay';

function resolveMarkSize(size: Size, shortestSide: number): number {
  if (size === 'sm') return shortestSide < 360 ? 56 : 64;
  if (size === 'md') return shortestSide < 360 ? 72 : shortestSide < 420 ? 80 : 88;
  if (size === 'lg') return shortestSide < 360 ? 96 : shortestSide < 420 ? 108 : 120;
  // overlay: el loader global. Pequeño, elegante, no invasivo.
  return shortestSide < 360 ? 96 : shortestSide < 420 ? 108 : shortestSide < 760 ? 120 : 128;
}

export function BrandedLoader({ size = 'md' }: { size?: Size }) {
  const { width, height } = useWindowDimensions();
  const shortestSide = Math.min(width, height);
  const markSize = useMemo(() => resolveMarkSize(size, shortestSide), [shortestSide, size]);

  const palette = useThemePalette();
  const ringColor = palette.steelGray;

  // Master animation value that drives all three rings
  const master = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const masterLoop = Animated.loop(
      Animated.timing(master, {
        toValue: 1,
        duration: 5000,
        // Linear avoids the slow-start feel on first mount, especially in `sm` size.
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );

    masterLoop.start();

    return () => {
      masterLoop.stop();
    };
  }, [master]);

  // Breathing sequence timeline (continuous, immediate movement from mount):
  // 0.00-0.12 wake-up (already moving, no visual stall)
  // 0.12-0.64 inhale (logo and rings already growing together)
  // 0.64-0.82 crest flow (logo nearly stable while rings continue)
  // 0.82-1.00 exhale (everything diminishes in reverse)

  // Ring 1: present earliest, grows with logo, then leads crest
  const ring1Scale = master.interpolate({
    inputRange: [0, 0.12, 0.64, 0.82, 1],
    outputRange: [0.92, 0.955, 1.01, 1.065, 0.95],
    extrapolate: 'clamp',
  });
  const ring1Opacity = master.interpolate({
    inputRange: [0, 0.12, 0.48, 0.72, 0.9, 1],
    outputRange: [0.02, 0.06, 0.08, 0.26, 0.1, 0.02],
    extrapolate: 'clamp',
  });

  // Ring 2: enters during inhale (not after), continues on crest
  const ring2Scale = master.interpolate({
    inputRange: [0, 0.16, 0.68, 0.84, 1],
    outputRange: [0.92, 0.95, 1, 1.055, 0.945],
    extrapolate: 'clamp',
  });
  const ring2Opacity = master.interpolate({
    inputRange: [0, 0.16, 0.56, 0.78, 0.9, 1],
    outputRange: [0.015, 0.045, 0.07, 0.22, 0.08, 0.015],
    extrapolate: 'clamp',
  });

  // Ring 3: lags behind but already growing before crest
  const ring3Scale = master.interpolate({
    inputRange: [0, 0.2, 0.72, 0.86, 1],
    outputRange: [0.92, 0.945, 0.995, 1.045, 0.94],
    extrapolate: 'clamp',
  });
  const ring3Opacity = master.interpolate({
    inputRange: [0, 0.2, 0.64, 0.82, 0.9, 1],
    outputRange: [0.01, 0.03, 0.05, 0.18, 0.06, 0.01],
    extrapolate: 'clamp',
  });

  const logoScale = master.interpolate({
    inputRange: [0, 0.12, 0.64, 0.82, 1],
    outputRange: [0.94, 0.97, 1.03, 1.02, 0.94],
    extrapolate: 'clamp',
  });

  const logoOpacity = master.interpolate({
    inputRange: [0, 0.12, 0.64, 0.82, 1],
    outputRange: [0.56, 0.64, 1, 0.96, 0.56],
    extrapolate: 'clamp',
  });

  const ringRadius = markSize * 0.55;
  const ringDiameter = ringRadius * 2;

  return (
    <View style={styles.container}>
      {/* Ring 3 - outermost */}
      <Animated.View
        style={[
          styles.ring,
          {
            width: ringDiameter,
            height: ringDiameter,
            borderRadius: ringRadius,
            borderWidth: 1.5,
            borderColor: ringColor,
            transform: [{ scale: ring3Scale }],
            opacity: ring3Opacity,
          },
        ]}
      />

      {/* Ring 2 - middle */}
      <Animated.View
        style={[
          styles.ring,
          {
            width: ringDiameter * 0.85,
            height: ringDiameter * 0.85,
            borderRadius: (ringDiameter * 0.85) / 2,
            borderWidth: 1.2,
            borderColor: ringColor,
            transform: [{ scale: ring2Scale }],
            opacity: ring2Opacity,
          },
        ]}
      />

      {/* Ring 1 - innermost */}
      <Animated.View
        style={[
          styles.ring,
          {
            width: ringDiameter * 0.7,
            height: ringDiameter * 0.7,
            borderRadius: (ringDiameter * 0.7) / 2,
            borderWidth: 1,
            borderColor: ringColor,
            transform: [{ scale: ring1Scale }],
            opacity: ring1Opacity,
          },
        ]}
      />

      {/* Center logo - breathing in sync with rings */}
      <Animated.View
        style={[
          styles.logoWrap,
          {
            width: markSize,
            height: markSize,
            transform: [{ scale: logoScale }],
            opacity: logoOpacity,
          },
        ]}
      >
        <Image
          source={require('../../assets/images/logo-cx.transparent.png')}
          resizeMode="contain"
          style={{ width: markSize, height: markSize }}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  ring: {
    position: 'absolute',
    borderColor: '#D4AF37',
  },
  logoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 10,
  },
});
