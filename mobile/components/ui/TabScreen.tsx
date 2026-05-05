import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { withAlpha } from '@/constants/globals';
import { useTabLayer } from '@/contexts/TabLayerContext';
import MaskedView from '@react-native-masked-view/masked-view';
import { useFocusEffect } from '@react-navigation/native';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useMemo, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

export function TabScreen({
  children,
  respectLayerSpacing = true,
  disableMask = false,
  disableTopMask = false,
}: {
  children: React.ReactNode;
  respectLayerSpacing?: boolean;
  disableMask?: boolean;
  disableTopMask?: boolean;
}) {
  const palette = useThemePalette();
  const opacity = useRef(new Animated.Value(0)).current;
  const {
    contentTopInset,
    menuCollapsedVisualHeight,
    menuVisualHeightValue,
    screenHeight,
  } = useTabLayer();
  const fadeAnimationRef = useRef<Animated.CompositeAnimation | null>(null);
  const fadeFallbackRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const resolvedTopMaskBaseHeight = disableTopMask ? 0 : Math.max(0, contentTopInset);
  const topFadeBandHeight = disableTopMask
    ? 0
    : Math.max(34, Math.min(72, Math.round(screenHeight * 0.058)));
  const startFadeFrom = Math.max(0, resolvedTopMaskBaseHeight / Math.max(1, screenHeight));
  const startFadeTo = Math.min(1, (resolvedTopMaskBaseHeight + topFadeBandHeight) / Math.max(1, screenHeight));
  const topTransitionSpan = Math.max(0.0001, startFadeTo - startFadeFrom);

  // Responsive top dead-space: ~25% lower, minus a tiny ratio where transparency is near zero.
  const topDeadSpaceRatio = Math.max(0, startFadeFrom * 0.75 - 0.006);
  const topDeadSpace = topDeadSpaceRatio * screenHeight;

  // Multi-stop ramp avoids the abrupt top edge and matches the softer
  // perceived transition of the bottom safe transparency area.
  const contentMaskStops = [
    0,
    startFadeFrom,
    startFadeFrom + topTransitionSpan * 0.14,
    startFadeFrom + topTransitionSpan * 0.30,
    startFadeFrom + topTransitionSpan * 0.48,
    startFadeFrom + topTransitionSpan * 0.66,
    startFadeFrom + topTransitionSpan * 0.82,
    startFadeTo,
    1,
  ] as const;

  // True zero-state symmetry: mirror the top mask's percentage height.
  const topMaskBaseHeight = resolvedTopMaskBaseHeight;
  const bottomFadeBaseHeight = disableTopMask
    ? Math.max(56, Math.round(menuCollapsedVisualHeight * 0.9))
    : topMaskBaseHeight;

  // Visible portion of bottom overlay = overlayTotal - menuRenderedHeight.
  // We want: visible = base at rest, visible = base + Δ when menu expands by Δ.
  // Solving: overlayTotal = 2⋅menuVisualHeight + (base − collapsed)
  //   At rest  (Δ=0):  visible = 2⋅collapsed + (base − collapsed) − collapsed = base  ✓
  //   Expanded (Δ>0):  visible = 2⋅(collapsed+Δ) + (base−collapsed) − (collapsed+Δ) = base+Δ  ✓
  const bottomFadeDriveOffset = bottomFadeBaseHeight - menuCollapsedVisualHeight;
  const bottomFadeHeight = useMemo(
    () => Animated.add(
      Animated.multiply(menuVisualHeightValue, 2),
      bottomFadeDriveOffset,
    ),
    [menuVisualHeightValue, bottomFadeDriveOffset]
  );

  useFocusEffect(
    useCallback(() => {
      fadeAnimationRef.current?.stop();
      if (fadeFallbackRef.current) {
        clearTimeout(fadeFallbackRef.current);
        fadeFallbackRef.current = null;
      }

      opacity.setValue(0);
      const animation = Animated.timing(opacity, {
        toValue: 1,
        duration: 180,
        useNativeDriver: true,
      });
      fadeAnimationRef.current = animation;
      animation.start(({ finished }) => {
        // Keep visual layer fully opaque even if native animation gets interrupted.
        if (!finished) {
          opacity.setValue(1);
        }
        if (fadeAnimationRef.current === animation) {
          fadeAnimationRef.current = null;
        }
      });

      fadeFallbackRef.current = setTimeout(() => {
        opacity.setValue(1);
        fadeFallbackRef.current = null;
      }, 260);

      return () => {
        fadeAnimationRef.current?.stop();
        fadeAnimationRef.current = null;
        if (fadeFallbackRef.current) {
          clearTimeout(fadeFallbackRef.current);
          fadeFallbackRef.current = null;
        }
        opacity.setValue(1);
      };
    }, [opacity])
  );

  const content = (
    <View
      style={[
        styles.content,
        respectLayerSpacing
          ? {
              paddingTop: topDeadSpace,
              paddingBottom: menuCollapsedVisualHeight,
            }
          : null,
      ]}
    >
      {children}
    </View>
  );

  if (disableMask) {
    return <Animated.View style={[styles.container, { opacity }]}>{content}</Animated.View>;
  }

  return (
    <Animated.View style={[styles.container, { opacity }]}>
      <MaskedView
        style={styles.container}
        maskElement={
          <LinearGradient
            colors={[
              'rgba(0,0,0,0)',
              'rgba(0,0,0,0.04)',
              'rgba(0,0,0,0.12)',
              'rgba(0,0,0,0.24)',
              'rgba(0,0,0,0.42)',
              'rgba(0,0,0,0.62)',
              'rgba(0,0,0,0.82)',
              'rgba(0,0,0,1)',
              'rgba(0,0,0,1)',
            ]}
            locations={contentMaskStops}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFillObject}
          />
        }
      >
        {content}
      </MaskedView>
      <Animated.View pointerEvents="none" style={[styles.bottomFadeOverlay, { height: bottomFadeHeight }]}>
        <LinearGradient
          colors={[
            withAlpha(palette.slateNavy, 0),
            withAlpha(palette.slateNavy, 0.58),
            palette.slateNavy,
          ]}
          locations={[0, 0.72, 1]}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
  bottomFadeOverlay: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
});
