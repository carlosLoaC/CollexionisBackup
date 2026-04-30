import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';

import type { BrandAnchor } from '../../common/brand-anchor';
import { MOTION } from '../../common/motion';
import BrandLockup from './BrandLockup';
import BrandOutro from './BrandOutro';

type BrandLaunchScreenProps = {
  readyToExit: boolean;
  targetAnchor?: BrandAnchor | null;
  /**
   * Fired exactly once, at the instant the splash starts its reveal
   * (black cover begins fading + morph begins). The root layout uses
   * this signal to mount the app-wide ScreenBackground in the same
   * frame, so the crossfade goes black → theme gradient with no
   * intermediate frame exposing one layer without the other.
   */
  onRevealStart?: () => void;
  /**
   * When true, the splash-owned lockup is handed off to the post-login
   * outro choreography (OLLE→C, IONIS→X, drop to menu). The parent
   * keeps this component mounted until `onOutroComplete` fires.
   */
  outroActive?: boolean;
  /** Screen-space X of the tab bar Home-slot center (drop target). */
  tabBarCenterX?: number;
  /** Screen-space Y of the tab bar center (drop target). */
  tabBarCenterY?: number;
  /** Size of the Home tab monogram icon — outro lands at this exact scale. */
  tabHomeIconSize?: number;
  /** Fires when the outro timeline finishes. */
  onOutroComplete?: () => void;
};

const LAUNCH_SCALE_RATIO = 1.18;
const MAX_LAUNCH_WIDTH_FACTOR = 0.38;
const ABSOLUTE_MAX_MARK = 160;

/**
 * Collexionis cold-start choreography — single shared lockup.
 *
 * This component OWNS the visible BrandLockup during the entire
 * pre-auth session. It mounts once and stays mounted until the user
 * authenticates — the same element that runs the intro is the one that
 * morphs to the home anchor, so there is never a position jump.
 *
 * Timeline:
 *   t=0                      : black cover fully opaque, BrandLockup
 *                              mounted with `staggered` so it runs its
 *                              own logo → title → tagline entrance.
 *   t=INTRO_TOTAL            : intro done; hold for INTRO_HOLD_MS.
 *   t=morph start (readyToExit):
 *                              translate + scale the entire lockup to
 *                              the anchor (MORPH_MS), crossfade the
 *                              black cover to transparent (THEME_REVEAL_MS).
 */
export function BrandLaunchScreen({
  readyToExit,
  targetAnchor,
  onRevealStart,
  outroActive = false,
  tabBarCenterX,
  tabBarCenterY,
  tabHomeIconSize,
  onOutroComplete,
}: BrandLaunchScreenProps) {
  const { width: screenWidth, height: screenHeight } = Dimensions.get('window');

  const targetMarkSize = targetAnchor?.markSize ?? Math.round(screenWidth * 0.3);
  const maxLaunchByWidth = Math.round(screenWidth * MAX_LAUNCH_WIDTH_FACTOR);
  const launchMarkSize = Math.min(
    Math.round(targetMarkSize * LAUNCH_SCALE_RATIO),
    maxLaunchByWidth,
    ABSOLUTE_MAX_MARK,
  );

  const morphScale = targetMarkSize / launchMarkSize;

  const splashMarkCenterY = Math.round(screenHeight * 0.42);
  const targetMarkCenterY = targetAnchor?.centerY ?? splashMarkCenterY;
  const translateYDelta = targetMarkCenterY - splashMarkCenterY;
  const wrapTop = splashMarkCenterY - launchMarkSize / 2;

  const blackCoverOpacity = useRef(new Animated.Value(1)).current;
  const lockupTranslateY = useRef(new Animated.Value(0)).current;
  const lockupScale = useRef(new Animated.Value(1)).current;
  const lockupOpacity = useRef(new Animated.Value(1)).current;

  const [introDone, setIntroDone] = useState(false);
  const paintedRef = useRef(false);
  const morphStartedRef = useRef(false);

  const onFirstLayout = useCallback(() => {
    if (paintedRef.current) return;
    paintedRef.current = true;
    void SplashScreen.hideAsync().catch(() => null);
  }, []);

  // The BrandLockup with `staggered` runs three steps of
  // STAGGER_STEP_MS each (logo → title → tagline), and the tagline
  // animation itself takes INTRO_TAGLINE_MS to finish.
  const introTotalMs =
    MOTION.STAGGER_STEP_MS * 2 + MOTION.INTRO_TAGLINE_MS + MOTION.INTRO_HOLD_MS;

  useEffect(() => {
    const timer = setTimeout(() => setIntroDone(true), introTotalMs);
    return () => clearTimeout(timer);
  }, [introTotalMs]);

  useEffect(() => {
    if (!readyToExit || !introDone || morphStartedRef.current) return;
    morphStartedRef.current = true;

    // Signal the root the instant the reveal begins, so the app-wide
    // background is mounted in the same frame the black cover starts
    // to fade. This eliminates the "intermediate background flash"
    // between the native splash and the animated splash.
    onRevealStart?.();

    Animated.parallel([
      Animated.timing(blackCoverOpacity, {
        toValue: 0,
        duration: MOTION.THEME_REVEAL_MS,
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(lockupTranslateY, {
        toValue: translateYDelta,
        duration: MOTION.MORPH_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(lockupScale, {
        toValue: morphScale,
        duration: MOTION.MORPH_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      onOutroComplete?.();
    });
  }, [blackCoverOpacity, introDone, lockupScale, lockupTranslateY, morphScale, readyToExit, translateYDelta]);

  // Hand-off: when outro starts, fade the splash-owned BrandLockup out
  // very fast (80 ms) while BrandOutro mounts at the same anchor. The
  // fade covers any sub-pixel mismatch between the one-Text wordmark
  // (BrandLockup) and the per-letter cell layout (BrandOutro).
  useEffect(() => {
    if (!outroActive) return;
    const anim = Animated.timing(lockupOpacity, {
      toValue: 0,
      duration: 80,
      easing: Easing.linear,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [lockupOpacity, outroActive]);

  return (
    <View style={styles.root} pointerEvents="box-none" onLayout={onFirstLayout}>
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFillObject, { backgroundColor: '#000000', opacity: blackCoverOpacity }]}
      />

      <Animated.View
        pointerEvents="none"
        style={[
          styles.lockupWrap,
          {
            top: wrapTop,
            transformOrigin: `50% ${launchMarkSize / 2}px`,
            opacity: lockupOpacity,
            transform: [{ translateY: lockupTranslateY }, { scale: lockupScale }],
          },
        ]}
      >
        <BrandLockup markSize={launchMarkSize} variant="launch" staggered />
      </Animated.View>

      {outroActive && targetAnchor ? (
        <BrandOutro
          anchor={targetAnchor}
          tabBarCenterX={tabBarCenterX ?? targetAnchor.centerX}
          tabBarCenterY={tabBarCenterY ?? targetAnchor.centerY}
          tabHomeIconSize={tabHomeIconSize ?? Math.round(targetAnchor.markSize * 0.45)}
          onComplete={onOutroComplete ?? (() => undefined)}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 50,
  },
  lockupWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    alignItems: 'center',
  },
});
