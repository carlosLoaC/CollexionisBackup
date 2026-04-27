import { AppViewMode, VIEW_MODE_DENSITY_ORDER } from '@/constants/view-modes';
import { PropsWithChildren, useEffect, useMemo, useRef } from 'react';
import { Animated, StyleProp, ViewStyle } from 'react-native';

const TRANSITION_DURATION_MS = 190;

type ViewModeTransitionProps = PropsWithChildren<{
  mode: AppViewMode;
  style?: StyleProp<ViewStyle>;
  fadeFrom?: number;
}>;

function getModeIndex(mode: AppViewMode): number {
  const index = VIEW_MODE_DENSITY_ORDER.indexOf(mode);
  return index < 0 ? 0 : index;
}

export function ViewModeTransition({ mode, style, children, fadeFrom = 0.84 }: ViewModeTransitionProps) {
  const progress = useRef(new Animated.Value(1)).current;
  const previousModeRef = useRef<AppViewMode>(mode);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const fallbackTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const direction = useMemo(() => {
    const previousIndex = getModeIndex(previousModeRef.current);
    const nextIndex = getModeIndex(mode);
    return nextIndex - previousIndex;
  }, [mode]);

  useEffect(() => {
    if (previousModeRef.current === mode) return;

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
      // Even if the animation is interrupted, keep the layer fully visible.
      if (!finished) {
        progress.setValue(1);
      }
      if (animationRef.current === animation) {
        animationRef.current = null;
      }
    });

    // Hard fail-safe for edge cases where native animation callback doesn't settle as expected.
    fallbackTimerRef.current = setTimeout(() => {
      progress.setValue(1);
      fallbackTimerRef.current = null;
    }, TRANSITION_DURATION_MS + 120);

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

  const startScale = direction > 0 ? 0.97 : direction < 0 ? 1.03 : 0.985;
  const animatedStyle = {
    opacity: progress.interpolate({
      inputRange: [0, 1],
      outputRange: [Math.max(0, Math.min(1, fadeFrom)), 1],
    }),
    transform: [
      {
        scale: progress.interpolate({
          inputRange: [0, 1],
          outputRange: [startScale, 1],
        }),
      },
    ],
  };

  return <Animated.View style={[{ flex: 1 }, style, animatedStyle]}>{children}</Animated.View>;
}
