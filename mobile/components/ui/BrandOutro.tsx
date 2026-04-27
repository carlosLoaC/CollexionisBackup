import MaskedView from '@react-native-masked-view/masked-view';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, View } from 'react-native';

import { LinearGradient } from '@/components/ui/AppLinearGradient';
import type { BrandAnchor } from '../../common/brand-anchor';
import CollexionisMark from './CollexionisMark';

/**
 * BrandOutro — post-login choreography ("Firma" variant).
 *
 * Narrative in ONE verb: "the word becomes the mark, the mark lands".
 *
 *   t=0 ─── 400ms       REDUCTION
 *     OLLE-IONIS fade to 0 in place (they don't move — they dim). The
 *     C and X stay lit, already targeted for the ring/inner positions.
 *     Premium easing: out(quart) — fast start, gentle settle.
 *
 *   t=400 ── 1000ms     TRANSMUTATION
 *     C scales to the ring diameter, X scales to the inner-X size.
 *     Both translate to the monogram optical center (offset by the
 *     bullets on the right). Meanwhile the real monogram PNG fades IN
 *     with a 200ms delay so at t≈1000 the CX silhouette and the mark
 *     are pixel-identical → single "aha" frame. inOut(cubic).
 *
 *   t=1000 ─ 1500ms     GRAVITY
 *     The monogram, now fully opaque, drops to the Home tab slot as
 *     ONE continuous interpolation. Easing: out(quart) — weight, not
 *     bounce. Letters ride underneath and dissolve silently.
 *
 * Why these numbers:
 *   - Total 1500ms is the sweet spot for luxury apps. 2800ms felt
 *     cinematic-ish but post-click friction > magic.
 *   - One logical verb per phase. The human brain parses single-verb
 *     transitions ("becomes", "lands") instantly; multi-verb
 *     ("collapse → merge → absorb → fall") feels slow regardless of
 *     actual duration.
 *   - Letter positions don't translate horizontally during reduction.
 *     Motion-less fade is what expensive brands do (Hermès, Aesop).
 */

const LETTERS = ['C', 'O', 'L', 'L', 'E', 'X', 'I', 'O', 'N', 'I', 'S'] as const;
const KEEP_LEFT = 0;
const KEEP_RIGHT = 5;

const CHROME = ['#F6F8FB', '#B9C0C7', '#4E545C', '#B9C0C7', '#F0F3F7'] as const;

const REDUCE_MS = 400;
const TRANSMUTE_MS = 600;
const GRAVITY_MS = 500;
export const BRAND_OUTRO_TOTAL_MS = REDUCE_MS + TRANSMUTE_MS + GRAVITY_MS;
/** Moment (ms) at which underlying scenes should begin fading out. */
export const BRAND_OUTRO_SCENE_FADE_START_MS = 0;
/** Moment (ms) at which the gravity act begins — safe to pre-mount the
 *  tabs beneath the overlay from this point forward. */
export const BRAND_OUTRO_DROP_START_MS = REDUCE_MS + TRANSMUTE_MS;

// Logo PNG empirical ratios (measured from logo-cx.transparent.png).
const LOGO_RING_DIAMETER_RATIO = 0.68;
const LOGO_INNER_X_RATIO = 0.33;
const LOGO_RING_OFFSET_X_RATIO = -0.04;
const LOGO_RING_OFFSET_Y_RATIO = 0.0;
const CAP_HEIGHT_RATIO = 0.7;

type BrandOutroProps = {
  anchor: BrandAnchor;
  tabBarCenterX: number;
  tabBarCenterY: number;
  tabHomeIconSize: number;
  onComplete: () => void;
};

export function BrandOutro({
  anchor,
  tabBarCenterX,
  tabBarCenterY,
  tabHomeIconSize,
  onComplete,
}: BrandOutroProps) {
  const reduce = useRef(new Animated.Value(0)).current;
  const transmute = useRef(new Animated.Value(0)).current;
  const gravity = useRef(new Animated.Value(0)).current;

  const { markSize, wordmarkSize, centerX, centerY } = anchor;

  const letterCellWidth = Math.round(wordmarkSize * 0.78);
  const rowWidth = letterCellWidth * LETTERS.length;
  const wordmarkRowHeight = Math.round(wordmarkSize * 1.3);
  const wordmarkOffset = Math.round(markSize * -0.04);
  const titleTopOffset = Math.round(markSize / 2 + wordmarkOffset);

  // ── Logo fusion math ────────────────────────────────────────────
  // Visible glyph height = wordmarkSize * CAP_HEIGHT_RATIO. We scale
  // the keeper letters so their visible height matches the logo feature
  // they're impersonating (ring diameter for C, inner X height for X).
  const cMergeScale =
    (markSize * LOGO_RING_DIAMETER_RATIO) / (wordmarkSize * CAP_HEIGHT_RATIO);
  const xMergeScale =
    (markSize * LOGO_INNER_X_RATIO) / (wordmarkSize * CAP_HEIGHT_RATIO);

  // Where the ring sits inside the mark wrapper (offset from geometric
  // center — bullets on the right push the optical center slightly left).
  const ringOffsetX = markSize * LOGO_RING_OFFSET_X_RATIO;
  const ringOffsetY = markSize * LOGO_RING_OFFSET_Y_RATIO;

  // Keeper positions at the end of transmutation — each letter's cell
  // slides so its center matches the ring center.
  // Cell i is positioned inside the title row at:
  //   titleRow left = centerX - rowWidth/2
  //   cell center X = (i + 0.5) * letterCellWidth  (relative to row)
  // Target (absolute):  centerX + ringOffsetX
  // ⇒ required translateX for cell i:
  //   ringOffsetX + (rowWidth/2 - (i + 0.5) * letterCellWidth)
  const keeperTargetXFor = (i: number) =>
    ringOffsetX + (rowWidth / 2 - (i + 0.5) * letterCellWidth);

  // Title row Y-shift so the row center lines up with the ring center.
  // Title row initial center Y (relative to centerY) = titleTopOffset + rowH/2
  // Target Y (relative to centerY)                   = ringOffsetY
  const titleRowInitialCenterY = titleTopOffset + wordmarkRowHeight / 2;
  const titleRowTargetTranslateY = ringOffsetY - titleRowInitialCenterY;

  // Drop target for the mark wrapper.
  const dropDeltaX = tabBarCenterX - centerX;
  const dropDeltaY = tabBarCenterY - centerY;
  const dropScale = tabHomeIconSize / markSize;

  const letterAnims = useMemo(() => {
    return LETTERS.map((_, i) => {
      const isKeeper = i === KEEP_LEFT || i === KEEP_RIGHT;

      if (isKeeper) {
        const targetX = keeperTargetXFor(i);
        const targetScale = i === KEEP_LEFT ? cMergeScale : xMergeScale;
        return {
          translateX: transmute.interpolate({
            inputRange: [0, 1],
            outputRange: [0, targetX],
          }),
          scale: transmute.interpolate({
            inputRange: [0, 1],
            outputRange: [1, targetScale],
          }),
          opacity: transmute.interpolate({
            // Keepers are visible through transmutation, then fade under
            // the monogram as it reaches full opacity.
            inputRange: [0, 0.85, 1],
            outputRange: [1, 1, 0],
            extrapolate: 'clamp',
          }),
        };
      }

      // Non-keepers dim in place during the REDUCE act. No horizontal
      // motion — motionless fade reads as "sophisticated" (Hermès).
      return {
        translateX: new Animated.Value(0),
        scale: new Animated.Value(1),
        opacity: reduce.interpolate({
          inputRange: [0, 1],
          outputRange: [1, 0],
          extrapolate: 'clamp',
        }),
      };
    });
    // keeperTargetXFor/cMergeScale/xMergeScale are pure functions of
    // props/layout, no memo dep needed beyond wordmarkSize/markSize.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce, transmute, letterCellWidth, markSize, wordmarkSize]);

  // Title row — rides up during transmutation so its center aligns
  // with the ring center. Tiny X nudge for the optical offset.
  const titleRowTranslateY = transmute.interpolate({
    inputRange: [0, 1],
    outputRange: [0, titleRowTargetTranslateY],
  });
  const titleRowTranslateX = transmute.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0], // already baked into keeperTargetXFor
  });

  // Mark — always visible (the BrandLockup has been showing it since
  // splash; we can't fade it in without breaking continuity). During
  // transmutation we let it PULSE subtly so the convergence reads as
  // "the letters are being claimed by the mark".
  const markPulseScale = transmute.interpolate({
    // 1 → 1.07 → 1 across transmutation; peak coincides with the
    // letters merging in (~0.7).
    inputRange: [0, 0.7, 1],
    outputRange: [1, 1.07, 1],
    extrapolate: 'clamp',
  });

  // Mark drop — ONE continuous timing, no mid keyframes.
  const markTranslateX = gravity.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dropDeltaX],
  });
  const markTranslateY = gravity.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dropDeltaY],
  });
  const markScale = gravity.interpolate({
    inputRange: [0, 1],
    outputRange: [1, dropScale],
  });

  // The letter wrapper rides with the mark during gravity (so the
  // vestigial chrome letters, if still barely visible, move together
  // and don't create a parallax smear).
  const letterWrapTranslateX = gravity.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dropDeltaX],
  });
  const letterWrapTranslateY = gravity.interpolate({
    inputRange: [0, 1],
    outputRange: [0, dropDeltaY],
  });
  const letterWrapScale = gravity.interpolate({
    inputRange: [0, 1],
    outputRange: [1, dropScale],
  });
  const letterWrapOpacity = gravity.interpolate({
    inputRange: [0, 0.4, 1],
    outputRange: [1, 0, 0],
    extrapolate: 'clamp',
  });

  useEffect(() => {
    const sequence = Animated.sequence([
      Animated.timing(reduce, {
        toValue: 1,
        duration: REDUCE_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(transmute, {
        toValue: 1,
        duration: TRANSMUTE_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(gravity, {
        toValue: 1,
        duration: GRAVITY_MS,
        easing: Easing.bezier(0.33, 0.0, 0.2, 1), // ease-out quartic feel
        useNativeDriver: true,
      }),
    ]);
    sequence.start(({ finished }) => {
      if (finished) onComplete();
    });
    return () => sequence.stop();
  }, [reduce, transmute, gravity, onComplete]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {/* MARK — always visible from t=0. Pulses subtly during
          transmutation as letters merge into it, then drops. */}
      <Animated.View
        style={{
          position: 'absolute',
          left: centerX - markSize / 2,
          top: centerY - markSize / 2,
          width: markSize,
          height: markSize,
          alignItems: 'center',
          justifyContent: 'center',
          transform: [
            { translateX: markTranslateX },
            { translateY: markTranslateY },
            { scale: markScale },
            { scale: markPulseScale },
          ],
        }}
      >
        <CollexionisMark size={markSize} />
      </Animated.View>

      {/* LETTERS — reduction + transmutation, then rides the drop. */}
      <Animated.View
        style={{
          position: 'absolute',
          left: centerX - rowWidth / 2,
          top: centerY + titleTopOffset,
          width: rowWidth,
          height: wordmarkRowHeight,
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          opacity: letterWrapOpacity,
          transform: [
            { translateX: letterWrapTranslateX },
            { translateY: letterWrapTranslateY },
            { translateX: titleRowTranslateX },
            { translateY: titleRowTranslateY },
            { scale: letterWrapScale },
          ],
        }}
      >
        {LETTERS.map((ch, i) => {
          const a = letterAnims[i];
          return (
            <Animated.View
              key={`${ch}-${i}`}
              style={{
                width: letterCellWidth,
                height: wordmarkRowHeight,
                alignItems: 'center',
                justifyContent: 'center',
                opacity: a.opacity,
                transform: [{ translateX: a.translateX }, { scale: a.scale }],
              }}
            >
              <MaskedView
                style={{ width: letterCellWidth, height: wordmarkRowHeight }}
                maskElement={
                  <View style={styles.letterCenter}>
                    <Text
                      style={[styles.letter, { fontSize: wordmarkSize, color: '#000' }]}
                      allowFontScaling={false}
                    >
                      {ch}
                    </Text>
                  </View>
                }
              >
                <LinearGradient
                  colors={CHROME}
                  start={{ x: 0.5, y: 0 }}
                  end={{ x: 0.5, y: 1 }}
                  locations={[0, 0.35, 0.52, 0.68, 1]}
                  style={StyleSheet.absoluteFill}
                />
              </MaskedView>
            </Animated.View>
          );
        })}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  letterCenter: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letter: {
    fontFamily: 'CormorantGaramond_700Bold',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
});

export default BrandOutro;
