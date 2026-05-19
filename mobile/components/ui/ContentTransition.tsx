import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { MOBILE_LOADING_MOTION } from '@/constants/loading-motion';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useAppShellReady } from '@/utils/app-shell-ready';
import { ReactNode, useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';

type LoaderSize = 'sm' | 'md' | 'overlay';

type ContentTransitionProps = {
  loading: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  loaderStyle?: StyleProp<ViewStyle>;
  label?: string;
  loaderSize?: LoaderSize;
  revealDurationMs?: number;
};

export function ContentTransition({
  loading,
  children,
  style,
  contentStyle,
  loaderStyle,
  label,
  loaderSize = 'md',
  revealDurationMs = MOBILE_LOADING_MOTION.contentRevealMs,
}: ContentTransitionProps) {
  const palette = useThemePalette();
  const appShellReady = useAppShellReady();
  const opacity = useRef(new Animated.Value(loading ? 0 : 1)).current;
  // Once the content has been revealed for the first time, we lock the
  // opacity at 1 and never re-animate. This is the industry-standard
  // "first-paint reveal" pattern: subsequent re-renders (taps, modals
  // opening, store revision ticks) must NOT cause a screen-wide fade
  // because that reads as a full-tab flash to the user. Loading states
  // after first reveal are local to their own surfaces (e.g. pull-to-
  // refresh spinners), not a global fade of the whole content host.
  const revealedRef = useRef(!loading);

  useEffect(() => {
    if (loading) {
      // Only allow a hard reset back to 0 if we have NEVER revealed yet.
      // After first reveal, ignore subsequent `loading=true` requests so
      // the screen never blanks out under the user's hand.
      if (!revealedRef.current) {
        opacity.setValue(0);
      }
      return;
    }

    if (revealedRef.current) {
      // Already revealed: keep stable at 1, no animation.
      opacity.setValue(1);
      return;
    }

    revealedRef.current = true;
    Animated.timing(opacity, {
      toValue: 1,
      duration: revealDurationMs,
      useNativeDriver: true,
    }).start();
  }, [loading, opacity, revealDurationMs]);

  return (
    <View style={[styles.root, style]}>
      {loading ? (
        // While the launch splash is still on screen (or fading away),
        // suppress the in-app loader entirely. The splash itself IS the
        // loading affordance during boot; rendering a BrandedLoader behind
        // a translucent fading splash would briefly flash as a ghost
        // spinner the instant the splash finishes its outro animation.
        appShellReady ? (
          <View pointerEvents="none" style={[styles.loaderHost, loaderStyle]}>
            <BrandedLoader size={loaderSize} />
            {label ? <Text style={[styles.label, { color: palette.collectorTextMeta }]}>{label}</Text> : null}
          </View>
        ) : (
          <View pointerEvents="none" style={[styles.loaderHost, loaderStyle]} />
        )
      ) : (
        <Animated.View style={[styles.contentHost, contentStyle, { opacity }]}>{children}</Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  loaderHost: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contentHost: {
    flex: 1,
  },
  label: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: '600',
  },
});
