import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { useTabLayer } from '@/contexts/TabLayerContext';
import {
  getGlobalTabPreContentInset,
  getGlobalTabTopFadeBandHeight,
  getGlobalTabTopFadePlateauRatio,
} from '@/utils/tab-content-inset';
import MaskedView from '@react-native-masked-view/masked-view';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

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
  const {
    contentTopInset,
    menuCollapsedVisualHeight,
    menuVisualHeightValue,
    screenHeight,
  } = useTabLayer();

  // ── TOP fade band ───────────────────────────────────────────────────────
  // Three zones (top → bottom):
  //   1. Soft plateau (alpha 0.30) — header reads on a faintly tinted area
  //      where content is still PERCEPTIBLE (capa 2 no se pierde).
  //   2. Long gentle ramp (alpha 0.30 → 1) — the "fade".
  //   3. Tiny alpha-1 buffer at the inner edge.
  const topFadeBandHeight = disableTopMask
    ? 0
    : getGlobalTabTopFadeBandHeight(screenHeight);
  const topStripHeight = topFadeBandHeight;
  const topPlateauRatio = getGlobalTabTopFadePlateauRatio(); // ~0.60

  const topDeadSpace = disableTopMask
    ? 0
    : getGlobalTabPreContentInset(contentTopInset, screenHeight);

  // ── BOTTOM mask ─────────────────────────────────────────────────────────
  // Same philosophy: alpha-0.30 plateau over the menu (content faintly
  // visible through icons), gentle ramp, alpha-1 above. Wider transition
  // (~10% of screen) so the curve reads as a soft vignette, not a cut.
  const totalBottomMaskHeight = Math.max(1, screenHeight - topStripHeight);
  const transitionPx = Math.max(1, Math.round(screenHeight * 0.10));
  const collapsedSoftZonePx = Math.max(1, menuCollapsedVisualHeight);

  const plateau1EndPx = Math.max(
    0,
    totalBottomMaskHeight - collapsedSoftZonePx - transitionPx,
  );
  const plateauSoftStartPx = Math.max(
    plateau1EndPx,
    totalBottomMaskHeight - collapsedSoftZonePx,
  );
  const plateau1End = plateau1EndPx / totalBottomMaskHeight;
  const plateauSoftStart = plateauSoftStartPx / totalBottomMaskHeight;
  const curveAt = (t: number): number =>
    plateau1End + (plateauSoftStart - plateau1End) * t;

  // Animated translateY: bind directly to menuVisualHeightValue (stable
  // Animated.Value updated by AppTabMenu's listener and spring callbacks).
  // We subtract the COLLAPSED reference (held in a stable ref) so the
  // result is `-(live - collapsed)` = -extraHeight*progress.
  const collapsedRef = useRef(new Animated.Value(menuCollapsedVisualHeight));
  collapsedRef.current.setValue(menuCollapsedVisualHeight);
  const bottomTranslateY = useMemo(
    () => Animated.subtract(collapsedRef.current, menuVisualHeightValue),
    [menuVisualHeightValue],
  );

  // TOP fade colors. Soft plateau at 0.30, then long gentle ramp to 1.
  const topFadeColors = [
    'rgba(0,0,0,0.30)',
    'rgba(0,0,0,0.30)',
    'rgba(0,0,0,0.40)',
    'rgba(0,0,0,0.55)',
    'rgba(0,0,0,0.72)',
    'rgba(0,0,0,0.86)',
    'rgba(0,0,0,0.95)',
    'rgba(0,0,0,1)',
  ] as const;
  const topFadeLocations = [
    0,
    topPlateauRatio,                                  // 0.60 — end of soft plateau
    topPlateauRatio + (1 - topPlateauRatio) * 0.20,   // 0.68
    topPlateauRatio + (1 - topPlateauRatio) * 0.40,   // 0.76
    topPlateauRatio + (1 - topPlateauRatio) * 0.60,   // 0.84
    topPlateauRatio + (1 - topPlateauRatio) * 0.80,   // 0.92
    topPlateauRatio + (1 - topPlateauRatio) * 0.92,   // 0.97
    1,
  ] as const;

  // BOTTOM fade colors. Mirror of the top: alpha-1 plateau, gentle ramp,
  // soft plateau at alpha 0.30 over the menu (content faintly visible
  // through the icons — capa 2 no se pierde).
  const bottomFadeColors = [
    'rgba(0,0,0,1)',
    'rgba(0,0,0,1)',
    'rgba(0,0,0,0.95)',
    'rgba(0,0,0,0.86)',
    'rgba(0,0,0,0.72)',
    'rgba(0,0,0,0.55)',
    'rgba(0,0,0,0.40)',
    'rgba(0,0,0,0.30)',
    'rgba(0,0,0,0.30)',
  ] as const;
  const bottomFadeLocations = [
    0,
    plateau1End,
    curveAt(0.10),
    curveAt(0.25),
    curveAt(0.45),
    curveAt(0.65),
    curveAt(0.85),
    plateauSoftStart,
    1,
  ] as const;

  // Mount-fade: cuando una tab se monta (lazy en el navigator), el
  // contenido entra con un fade suave. Combinado con el cross-fade del
  // título en CollectorLayerHeader, la transición entre tabs lee como
  // un swap natural (header primero, contenido después).
  const mountOpacity = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.timing(mountOpacity, {
      toValue: 1,
      duration: 280,
      delay: 80,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start();
  }, [mountOpacity]);

  const content = (
    <Animated.View
      style={[
        styles.content,
        { opacity: mountOpacity },
        respectLayerSpacing
          ? {
              paddingTop: topDeadSpace,
              paddingBottom: menuCollapsedVisualHeight,
            }
          : null,
      ]}
    >
      {children}
    </Animated.View>
  );

  if (disableMask) {
    return <View style={styles.container}>{content}</View>;
  }

  // The mask is composed of TWO non-overlapping vertical regions:
  //  - Top fade strip (0..topStripHeight): static.
  //  - Bottom region (topStripHeight..screenBottom): clipped wrapper that
  //    contains:
  //      • a STATIC backdrop layer painted with the soft-plateau color
  //        (alpha 0.30 black). This fills the wrapper unconditionally.
  //      • an ANIMATED gradient on top, translated upward by the menu
  //        delta. As the gradient slides up, the gap at the bottom is
  //        seamlessly covered by the static backdrop — the soft plateau
  //        of the gradient matches the backdrop exactly, so there is no
  //        visible seam, no "dark rectangle".
  //
  // Effect: the visible curve appears to follow the menu's top edge while
  // the soft plateau extends naturally to cover the expanded menu rows.
  const maskElement = (
    <View style={StyleSheet.absoluteFillObject} pointerEvents="none">
      <View
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: topStripHeight,
          bottom: 0,
          overflow: 'hidden',
        }}
      >
        <View
          style={[
            StyleSheet.absoluteFillObject,
            { backgroundColor: 'rgba(0,0,0,0.30)' },
          ]}
        />
        <Animated.View
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: 0,
            height: totalBottomMaskHeight,
            transform: [{ translateY: bottomTranslateY }],
          }}
        >
          <LinearGradient
            colors={bottomFadeColors as unknown as readonly [string, string, ...string[]]}
            locations={bottomFadeLocations}
            start={{ x: 0.5, y: 0 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFillObject}
          />
        </Animated.View>
      </View>
      {topStripHeight > 0 ? (
        <LinearGradient
          colors={topFadeColors as unknown as readonly [string, string, ...string[]]}
          locations={topFadeLocations}
          start={{ x: 0.5, y: 0 }}
          end={{ x: 0.5, y: 1 }}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, height: topStripHeight }}
        />
      ) : null}
    </View>
  );

  return (
    <View style={styles.container}>
      <MaskedView style={styles.container} maskElement={maskElement}>
        {content}
      </MaskedView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  content: {
    flex: 1,
  },
});
