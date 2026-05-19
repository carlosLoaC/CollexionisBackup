import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { MOBILE_LOADING_MOTION } from '@/constants/loading-motion';
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleProp, StyleSheet, ViewStyle } from 'react-native';

type LoaderSize = 'sm' | 'md' | 'overlay';

type LocalLoadingOverlayProps = {
  visible: boolean;
  style?: StyleProp<ViewStyle>;
  loaderSize?: LoaderSize;
  fadeInDurationMs?: number;
  fadeOutDurationMs?: number;
  /**
   * When true, the overlay swallows touch events while visible — used to
   * block underlying inputs during a hydration/sync wait so the user cannot
   * edit fields before the remote round-trip resolves.
   */
  blockTouches?: boolean;
};

export function LocalLoadingOverlay({
  visible,
  style,
  loaderSize = 'md',
  fadeInDurationMs = MOBILE_LOADING_MOTION.localOverlayEnterMs,
  fadeOutDurationMs = MOBILE_LOADING_MOTION.localOverlayExitMs,
  blockTouches = false,
}: LocalLoadingOverlayProps) {
  const opacity = useRef(new Animated.Value(0)).current;
  const [mounted, setMounted] = useState(visible);

  useEffect(() => {
    if (visible) {
      setMounted(true);
      Animated.timing(opacity, {
        toValue: 1,
        duration: fadeInDurationMs,
        useNativeDriver: true,
      }).start();
      return;
    }

    if (!mounted) return;

    Animated.timing(opacity, {
      toValue: 0,
      duration: fadeOutDurationMs,
      useNativeDriver: true,
    }).start(({ finished }) => {
      if (finished) setMounted(false);
    });
  }, [fadeInDurationMs, fadeOutDurationMs, mounted, opacity, visible]);

  if (!mounted) return null;

  return (
    <Animated.View pointerEvents={blockTouches && visible ? 'auto' : 'none'} style={[styles.overlay, style, { opacity }]}>
      <BrandedLoader size={loaderSize} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 30,
  },
});
