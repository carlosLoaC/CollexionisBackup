import { AppViewMode, VIEW_MODE_DENSITY_ORDER } from '@/constants/view-modes';
import { PropsWithChildren, useEffect, useRef } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';

// Total duration of the zoom-through morph. Tuned to feel snappy yet
// continuous — short enough that a quick sequence of pinches doesn't queue
// up jank, long enough for the eye to read the change as a transition
// instead of a flash.
const TRANSITION_DURATION_MS = 280;

type ViewModeTransitionProps = PropsWithChildren<{
  mode: AppViewMode;
  style?: StyleProp<ViewStyle>;
  /**
   * @deprecated kept for backwards compatibility. The new transition uses
   * a scale-coupled zoom-through, not a flat opacity dim. Ignored.
   */
  fadeFrom?: number;
}>;

function getModeIndex(mode: AppViewMode): number {
  const index = VIEW_MODE_DENSITY_ORDER.indexOf(mode);
  return index < 0 ? 0 : index;
}

/**
 * View-mode morph transition.
 *
 * Visual contract: when the user pinches to switch between card / list /
 * checklist, the screen should feel like it ZOOMS through the swap, not
 * flash-dim and pop. To achieve that with a single mounted FlatList we run
 * a coupled `scale + opacity` keyframe over `TRANSITION_DURATION_MS`:
 *
 *   t = 0.0  → scale 1.00, opacity 1.00  (just before the swap)
 *   t = 0.5  → scale  pk , opacity 0.55  (swap moment, masked by scale + dim)
 *   t = 1.0  → scale 1.00, opacity 1.00  (settled at the new mode)
 *
 * `pk` (peak scale) is direction-aware:
 *   - Going to a DENSER mode (more columns)    → pk = 1.06  (zoom-in feel)
 *   - Going to a SPARSER mode (fewer columns)  → pk = 0.94  (zoom-out feel)
 *
 * This mirrors the user's pinch gesture: pinch-out (spread) increases
 * density and the screen feels like it zooms in; pinch-in (close) reduces
 * density and the screen feels like it pulls back. The opacity dip at
 * t=0.5 (and only at t=0.5) hides the FlatList key-driven re-layout that
 * happens at the swap, eliminating the previous "opaque flash" artefact.
 */
export function ViewModeTransition({ mode, style, children }: ViewModeTransitionProps) {
  // 1 == settled state. We jump to 0 on every mode change and animate back
  // to 1 over the transition window.
  const progress = useRef(new Animated.Value(1)).current;
  const previousModeRef = useRef<AppViewMode>(mode);
  const directionRef = useRef(1);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (previousModeRef.current === mode) return;

    const previousIndex = getModeIndex(previousModeRef.current);
    const nextIndex = getModeIndex(mode);
    // Density delta: positive == denser (pinch-in feel), negative == sparser
    // (pinch-out feel). 0 should never happen here (we early-returned on
    // identical modes) but defaults to 1 as a safety.
    const delta = nextIndex - previousIndex;
    directionRef.current = delta === 0 ? 1 : delta > 0 ? 1 : -1;

    animationRef.current?.stop();
    if (fallbackTimerRef.current) {
      clearTimeout(fallbackTimerRef.current);
      fallbackTimerRef.current = null;
    }

    progress.setValue(0);
    const animation = Animated.timing(progress, {
      toValue: 1,
      duration: TRANSITION_DURATION_MS,
      useNativeDriver: true,
    });
    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (!finished) progress.setValue(1);
      if (animationRef.current === animation) animationRef.current = null;
    });

    // Fail-safe in case the native driver callback never settles.
    fallbackTimerRef.current = setTimeout(() => {
      progress.setValue(1);
      fallbackTimerRef.current = null;
    }, TRANSITION_DURATION_MS + 140);

    previousModeRef.current = mode;
  }, [mode, progress]);

  useEffect(() => {
    return () => {
      animationRef.current?.stop();
      if (fallbackTimerRef.current) {
        clearTimeout(fallbackTimerRef.current);
      }
      progress.setValue(1);
    };
  }, [progress]);

  // Peak scale is direction-aware. When going denser, briefly scale UP at
  // the swap (zoom-in feel). When going sparser, briefly scale DOWN at the
  // swap (zoom-out feel). The asymmetric peak vs. settled state creates a
  // continuous morph instead of a discrete flash.
  const peakScale = directionRef.current >= 0 ? 1.06 : 0.94;

  const animatedStyle = {
    opacity: progress.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: [1, 0.55, 1],
    }),
    transform: [
      {
        scale: progress.interpolate({
          inputRange: [0, 0.5, 1],
          outputRange: [1, peakScale, 1],
        }),
      },
    ],
  };

  return <Animated.View style={[{ flex: 1 }, style, animatedStyle]}>{children}</Animated.View>;
}

