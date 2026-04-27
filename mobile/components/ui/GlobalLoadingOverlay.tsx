import { useLoadingOverlay } from '@/contexts/LoadingOverlayContext';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Animated, StyleSheet } from 'react-native';
import { useEffect, useRef } from 'react';

export function GlobalLoadingOverlay() {
  const { activeCount } = useLoadingOverlay();
  const loaderOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (activeCount > 0) {
      Animated.timing(loaderOpacity, {
        toValue: 1,
        duration: 260,
        useNativeDriver: true,
      }).start();
    } else {
      Animated.timing(loaderOpacity, {
        toValue: 0,
        duration: 220,
        useNativeDriver: true,
      }).start();
    }
  }, [activeCount, loaderOpacity]);

  if (activeCount <= 0) return null;

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.overlay,
        {
          opacity: loaderOpacity,
        },
      ]}
    >
      <BrandedLoader size="overlay" />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
    zIndex: 80,
  },
});
