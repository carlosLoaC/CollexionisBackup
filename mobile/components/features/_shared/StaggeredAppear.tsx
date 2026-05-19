import React, { useEffect, useRef } from 'react';
import { Animated, Easing, type ViewStyle, type StyleProp } from 'react-native';

/**
 * StaggeredAppear — premium "uno por uno" entrance animation.
 *
 * The whole product feels markedly different when cards bloom into view in a
 * controlled cascade instead of slamming on screen all at once. This is the
 * difference between an "inventory app" and a "collector's app".
 *
 * Rules baked into this primitive (do NOT loosen without good reason):
 *  - Step ≤ 35 ms between siblings → still feels fast, not slow.
 *  - Cap at index 12 → long lists never get punished with extra delay.
 *  - Duration 220 ms with `out-cubic` → premium settle, not lazy.
 *  - Tiny translateY (8 → 0) for editorial lift; no scale, no overshoot.
 *  - Native driver always — opacity + transform only, never layout.
 *  - One animation per mount: re-renders DO NOT replay it. List recycling is
 *    handled by the parent (FlatList recycles cells; each new cell is a
 *    fresh mount, which is exactly when the animation should play).
 */
export type StaggeredAppearProps = {
  index: number;
  children: React.ReactNode;
  /** Ms between consecutive items. Default 35 ms. */
  stepMs?: number;
  /** After this index, no extra delay is added. Default 12. */
  cap?: number;
  /** Total fade duration in ms. Default 220. */
  duration?: number;
  /** Initial translateY in px. Default 8. */
  translateFrom?: number;
  /** Set to false to disable the animation entirely. */
  enabled?: boolean;
  style?: StyleProp<ViewStyle>;
};

export function StaggeredAppear({
  index,
  children,
  stepMs = 35,
  cap = 12,
  duration = 220,
  translateFrom = 8,
  enabled = true,
  style,
}: StaggeredAppearProps) {
  const opacity = useRef(new Animated.Value(enabled ? 0 : 1)).current;
  const translateY = useRef(new Animated.Value(enabled ? translateFrom : 0)).current;

  useEffect(() => {
    if (!enabled) {
      opacity.setValue(1);
      translateY.setValue(0);
      return;
    }
    const safeIndex = Math.max(0, Math.min(cap, Math.floor(index ?? 0)));
    const delay = safeIndex * stepMs;
    const anim = Animated.parallel([
      Animated.timing(opacity, {
        toValue: 1,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(translateY, {
        toValue: 0,
        duration,
        delay,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);
    anim.start();
    return () => {
      anim.stop();
    };
    // Intentionally only run on mount — we never want this to replay
    // on prop changes; FlatList already remounts cells on data change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <Animated.View style={[{ opacity, transform: [{ translateY }] }, style]}>
      {children}
    </Animated.View>
  );
}
