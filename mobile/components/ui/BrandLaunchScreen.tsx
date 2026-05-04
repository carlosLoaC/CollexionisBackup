import * as SplashScreen from 'expo-splash-screen';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';

import type { BrandAnchor } from '../../common/brand-anchor';
import { MOTION } from '../../common/motion';
import BrandLockup from './BrandLockup';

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
  /** Fires when the outro timeline finishes. */
  onOutroComplete?: () => void;
};

const LAUNCH_SCALE_RATIO = 1.12;
const MAX_LAUNCH_WIDTH_FACTOR = 0.26;
const ABSOLUTE_MAX_MARK = 104;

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

  const splashMarkCenterY = Math.round(screenHeight * 0.39);
  const targetMarkCenterY = targetAnchor?.centerY ?? splashMarkCenterY;
  const translateYDelta = targetMarkCenterY - splashMarkCenterY;
  const wrapTop = splashMarkCenterY - launchMarkSize / 2;

  const blackCoverOpacity = useRef(new Animated.Value(1)).current;
  const lockupTranslateY = useRef(new Animated.Value(0)).current;
  const lockupScale = useRef(new Animated.Value(1)).current;

  const [introDone, setIntroDone] = useState(false);
  const [enableLaunchShimmer, setEnableLaunchShimmer] = useState(false);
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
        duration: Math.round(MOTION.THEME_REVEAL_MS * 1.25),
        easing: Easing.inOut(Easing.sin),
        useNativeDriver: true,
      }),
      Animated.timing(lockupTranslateY, {
        toValue: translateYDelta,
        duration: Math.round(MOTION.MORPH_MS * 1.2),
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(lockupScale, {
        toValue: morphScale,
        duration: Math.round(MOTION.MORPH_MS * 1.2),
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
    ]).start(() => {
      setEnableLaunchShimmer(true);
      onOutroComplete?.();
    });
  }, [blackCoverOpacity, introDone, lockupScale, lockupTranslateY, morphScale, readyToExit, translateYDelta]);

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
            transform: [{ translateY: lockupTranslateY }, { scale: lockupScale }],
          },
        ]}
      >
        <BrandLockup
          markSize={launchMarkSize}
          variant="launch"
          staggered
          enableShimmer={enableLaunchShimmer}
        />
      </Animated.View>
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
