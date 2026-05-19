// =============================================================================
//  CrystalSheen — slow diagonal "vitrine glass" reflection animated across
//  the image of a showcase card.
// =============================================================================
//
//  This is a polish primitive. The intent is to make the image feel like it
//  sits *under cristal*, the way a coleccionable rests inside a real glass
//  vitrine. A faint diagonal highlight drifts across the surface every few
//  seconds — slow enough to be subliminal, bright enough that the brain
//  registers "this is a premium object, not a Reddit screenshot".
//
//  Why not a static linear gradient? Because static is what every other app
//  has. The motion is what sells the perception.
//
//  Mechanics
//  ---------
//  - A LinearGradient stripe at ~25° rotation (via skew transform).
//  - The stripe is twice the container width.
//  - We animate `translateX` from -width to +width over ~6s, then loop with
//    a 4s rest pause so it doesn't feel hyperactive.
//  - Uses the native driver — zero JS cost during the loop.
// =============================================================================

import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { withAlpha } from '@/constants/globals';
import { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, type ColorValue } from 'react-native';

type CrystalSheenProps = {
  /** Width of the parent (the image container). */
  width: number;
  /** Height of the parent. */
  height: number;
  /** Highlight color — usually palette.ivoryWhite or status accent. */
  color: ColorValue;
  /** Peak alpha of the sheen stripe. Default 0.22. */
  intensity?: number;
  /** Disable the loop (e.g., reduced-motion preference). */
  enabled?: boolean;
};

export function CrystalSheen({
  width,
  height,
  color,
  intensity = 0.22,
  enabled = true,
}: CrystalSheenProps) {
  const offset = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!enabled || !width) return undefined;
    offset.setValue(0);
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(offset, {
          toValue: 1,
          duration: 5800,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        // Rest before next sweep — keeps the effect subtle, not nervous.
        Animated.delay(4200),
      ]),
    );
    loop.start();
    return () => {
      loop.stop();
      offset.stopAnimation();
    };
  }, [enabled, offset, width]);

  if (!enabled || !width) return null;

  const stripeWidth = Math.round(width * 0.55);
  const travel = width + stripeWidth;
  const translateX = offset.interpolate({
    inputRange: [0, 1],
    outputRange: [-stripeWidth, travel],
  });

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFillObject,
        styles.clip,
      ]}
    >
      <Animated.View
        style={[
          {
            position: 'absolute',
            top: -height * 0.2,
            bottom: -height * 0.2,
            left: 0,
            width: stripeWidth,
            transform: [
              { translateX },
              // ~22° diagonal — reads as a vitrine reflection rather than a
              // straight wipe.
              { skewX: '-22deg' },
            ],
          },
        ]}
      >
        <LinearGradient
          colors={[
            withAlpha(String(color), 0),
            withAlpha(String(color), intensity),
            withAlpha(String(color), 0),
          ]}
          locations={[0, 0.5, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  clip: { overflow: 'hidden' },
});
