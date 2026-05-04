import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BRAND_HALO } from '../../common/brand-depth';
import { MOTION } from '../../common/motion';
import { withAlpha } from '../../constants/globals';
import { useI18n } from '../../contexts/I18nContext';
import { useThemePalette } from '../../hooks/use-theme-palette';
import { LinearGradient } from './AppLinearGradient';
import CollexionisMark from './CollexionisMark';

const WORDMARK_ASSET = require('../../assets/images/wordmark-tight.png');

export type BrandLockupVariant = 'launch' | 'home';

type BrandLockupProps = {
  /** Size of the monogram mark. */
  markSize?: number;
  /** 'home' = normal composition. 'launch' = splash orchestration. */
  variant?: BrandLockupVariant;
  /**
   * When true, children enter with a staggered timeline:
   *   1) logo fade/scale
   *   2) title fade + translateY
   *   3) tagline wipe from left → right
   * When false, everything is visible immediately (used as the home
   * anchor, where the splash already completed the intro for us).
   */
  staggered?: boolean;
};

/**
 * Collexionis brand lockup — the ONLY visible brand surface.
 *
 * Three stacked elements (top → bottom):
 *   1. CollexionisMark (logo)
 *   2. COLLEXIONIS (metallic wordmark, echoes the logo)
 *   3. Tagline (accent ↔ secondary gradient, smaller)
 *
 * Geometry is fully derived from `markSize` so the splash (scaled-up)
 * and the home (native size) share identical composition. No hairlines
 * flank the title — they caused a visual asymmetry and cluttered the
 * composition. The ma between the logo and the wordmark is compensated
 * with a negative margin (logo PNG has baked-in padding).
 *
 *   wordmarkSize   = markSize * 0.26   (bold, hero-grade title)
 *   wordmarkOffset = markSize * -0.06  (tight ma into logo padding)
 *   taglineSize    = wordmarkSize * 0.36
 *   taglineGap     = markSize * 0.14
 */
export default function BrandLockup({
  markSize = 120,
  variant = 'home',
  staggered = false,
}: BrandLockupProps) {
  const { width: viewportWidth } = useWindowDimensions();
  const palette = useThemePalette();
  const { t } = useI18n();

  // Animated values — driven ONLY when `staggered` is true.
  const markOpacity = useRef(new Animated.Value(staggered ? 0 : 1)).current;
  const markScale = useRef(new Animated.Value(staggered ? 0.9 : 1)).current;
  const titleOpacity = useRef(new Animated.Value(staggered ? 0 : 1)).current;
  const titleTranslateY = useRef(new Animated.Value(staggered ? 12 : 0)).current;
  const taglineOpacity = useRef(new Animated.Value(staggered ? 0 : 1)).current;
  const taglineTranslateX = useRef(new Animated.Value(staggered ? -24 : 0)).current;
  const taglineWipe = useRef(new Animated.Value(staggered ? 0 : 1)).current;

  // Shimmer — a single left-to-right sweep on the wordmark, runs once
  // after landing in the home variant. `shimmerX` is normalized: -1 =
  // fully left (invisible), +2 = fully right (invisible). Only used
  // when variant is 'home' and staggered is false.
  const shimmerX = useRef(new Animated.Value(-1)).current;

  // Shimmer entrance for home variant.
  useEffect(() => {
    if (staggered || variant !== 'home') return;

    const timer = setTimeout(() => {
      Animated.timing(shimmerX, {
        toValue: 2,
        duration: MOTION.SHIMMER_MS,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start();
    }, MOTION.SHIMMER_DELAY_MS);

    return () => clearTimeout(timer);
  }, [shimmerX, staggered, variant]);

  // Staggered entrance.
  useEffect(() => {
    if (!staggered) return;

    const anim = Animated.stagger(MOTION.STAGGER_STEP_MS, [
      // 1) logo
      Animated.parallel([
        Animated.timing(markOpacity, {
          toValue: 1,
          duration: MOTION.INTRO_MARK_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.spring(markScale, {
          toValue: 1,
          tension: 58,
          friction: 10,
          useNativeDriver: true,
        }),
      ]),
      // 2) title
      Animated.parallel([
        Animated.timing(titleOpacity, {
          toValue: 1,
          duration: MOTION.INTRO_TITLE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(titleTranslateY, {
          toValue: 0,
          duration: MOTION.INTRO_TITLE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]),
      // 3) tagline — wipe left→right via clip + slide
      Animated.parallel([
        Animated.timing(taglineOpacity, {
          toValue: 1,
          duration: MOTION.INTRO_TAGLINE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(taglineTranslateX, {
          toValue: 0,
          duration: MOTION.INTRO_TAGLINE_MS,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(taglineWipe, {
          toValue: 1,
          duration: MOTION.INTRO_TAGLINE_MS,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: false,
        }),
      ]),
    ]);

    anim.start();
    return () => anim.stop();
  }, [
    markOpacity, markScale, staggered,
    taglineOpacity, taglineTranslateX, taglineWipe,
    titleOpacity, titleTranslateY,
  ]);

  // Locked proportions (same in both variants for pixel-identical morph).
  // The wordmark is the hero element: wide letter-spacing makes it read
  // with real gravitas instead of "apretado".
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  const horizontalPadding = clamp(Math.round(viewportWidth * 0.07), 16, 48);
  // Keep the lockup width aligned with auth form inputs for visual consistency.
  const formAlignedWidth = clamp(Math.round(viewportWidth * 0.9), 300, 560);
  const availableWordmarkWidth = Math.max(180, Math.min(formAlignedWidth, Math.round(viewportWidth - horizontalPadding * 2)));
  // Visual goal: the wordmark letters' cap-height equals the visible
  // height of the X glyph inside the mark. The logo PNG is now cropped
  // tight to its content (no transparent padding), so the X glyph
  // measured against canvas height = 0.754. wordmark-tight.png is
  // cropped flush so its image height equals the letter cap-height.
  const baseWordmarkHeight = Math.max(20, Math.round(markSize * 0.754));
  const WORDMARK_TRUE_ASPECT = 646 / 50; // 12.92
  const baseWordmarkWidth = Math.max(180, Math.round(baseWordmarkHeight * WORDMARK_TRUE_ASPECT));
  const widthScale = Math.min(1, availableWordmarkWidth / baseWordmarkWidth);
  const effectiveMarkSize = Math.max(72, Math.round(markSize * widthScale));
  const wordmarkHeight = Math.max(20, Math.round(baseWordmarkHeight * widthScale));
  const wordmarkWidth = Math.min(availableWordmarkWidth, Math.round(baseWordmarkWidth * widthScale));
  const markToWordmarkGap = Math.max(8, Math.round(effectiveMarkSize * 0.08));
  const wordmarkOffset = markToWordmarkGap;
  const wordmarkRowHeight = wordmarkHeight;
  const taglineGap = Math.max(8, Math.round(effectiveMarkSize * 0.1));

  // Tagline — small eyebrow. Sized very conservatively so that even at
  // LAUNCH scale it never overflows the screen width. The text itself
  // uses `adjustsFontSizeToFit` so any residual overflow auto-shrinks
  // in place without wrapping to a second line.
  const taglineSize = Math.max(9, Math.min(11, Math.round(effectiveMarkSize * 0.075)));
  const taglineSpacing = Math.max(1.2, Math.min(2, effectiveMarkSize * 0.015));
  const taglineWidth = wordmarkWidth;

  const taglineTextStyle = [
    styles.tagline,
    {
      fontSize: taglineSize,
      letterSpacing: taglineSpacing,
      lineHeight: Math.round(taglineSize * 1.6),
    },
  ];

  // ─── HOME: horizontal lockup geometry ─────────────────────────────────────
  // Mark height = same as the mark the splash morphed to (markSize). The
  // wordmark image is fixed-aspect (646×50 ≈ 12.92:1) and is sized so its
  // cap-height visually matches the mark. We use markSize * 0.34 as the
  // wordmark height — that is roughly its visual cap-height ratio vs the
  // mark's visible cap. A small gap separates them.
  const WORDMARK_ASPECT = 646 / 50;
  const HOME_TOTAL_AVAILABLE = Math.max(180, Math.min(formAlignedWidth, Math.round(viewportWidth - horizontalPadding * 2)));
  const HOME_MARK_BASE = effectiveMarkSize;
  const HOME_GAP_BASE = Math.max(8, Math.round(HOME_MARK_BASE * 0.12));
  const HOME_WORDMARK_H_BASE = Math.max(16, Math.round(HOME_MARK_BASE * 0.31));
  const HOME_WORDMARK_W_BASE = Math.round(HOME_WORDMARK_H_BASE * WORDMARK_ASPECT);
  const homeRowBaseWidth = HOME_MARK_BASE + HOME_GAP_BASE + HOME_WORDMARK_W_BASE;
  const homeRowScale = Math.min(1, HOME_TOTAL_AVAILABLE / Math.max(homeRowBaseWidth, 1));

  const HOME_MARK_SIZE = Math.max(64, Math.round(HOME_MARK_BASE * homeRowScale));
  const HOME_GAP = Math.max(6, Math.round(HOME_GAP_BASE * homeRowScale));
  const HOME_WORDMARK_W = Math.max(
    120,
    Math.min(HOME_TOTAL_AVAILABLE - HOME_MARK_SIZE - HOME_GAP, Math.round(HOME_WORDMARK_W_BASE * homeRowScale)),
  );
  const HOME_WORDMARK_H = Math.max(16, Math.round(HOME_WORDMARK_W / WORDMARK_ASPECT));
  const homeTaglineGap = Math.max(8, Math.round(HOME_MARK_SIZE * 0.18));
  const homeTaglineSize = Math.max(8, Math.min(10, Math.round(HOME_MARK_SIZE * 0.09)));
  const homeTaglineSpacing = Math.max(1.5, Math.min(2.5, HOME_MARK_SIZE * 0.025));

  if (variant === 'home') {
    return (
      <View style={styles.wrap}>
        {/* Horizontal lockup: [mark] [gap] [wordmark] — centered via alignItems:'center' on wrap */}
        <View style={{ flexDirection: 'row', alignItems: 'center' }}>
          {/* Mark with ambient halo */}
          <View style={{ width: HOME_MARK_SIZE, height: HOME_MARK_SIZE, alignItems: 'center', justifyContent: 'center' }}>
            <View
              pointerEvents="none"
              style={{
                position: 'absolute',
                width: HOME_MARK_SIZE * BRAND_HALO.sizeMultiplier,
                height: HOME_MARK_SIZE * BRAND_HALO.sizeMultiplier,
                opacity: BRAND_HALO.homeOpacity,
              }}
            >
              <Svg width="100%" height="100%">
                <Defs>
                  <RadialGradient id="cx-home-halo" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
                    <Stop offset="0%" stopColor={palette.accent} stopOpacity={BRAND_HALO.centerAlpha} />
                    <Stop offset="55%" stopColor={palette.accent} stopOpacity={BRAND_HALO.centerAlpha * 0.3} />
                    <Stop offset="100%" stopColor={palette.accent} stopOpacity={0} />
                  </RadialGradient>
                </Defs>
                <Rect x="0" y="0" width="100%" height="100%" fill="url(#cx-home-halo)" />
              </Svg>
            </View>
            <CollexionisMark size={HOME_MARK_SIZE} />
          </View>

          <View style={{ width: HOME_GAP }} />

          {/* Wordmark image — sized to visually match mark cap-height */}
          <View style={{ width: HOME_WORDMARK_W, height: HOME_WORDMARK_H, overflow: 'hidden' }}>
            <Image source={WORDMARK_ASSET} resizeMode="contain" style={styles.wordmarkImage} />
            {/* Shimmer sweep — once after landing */}
            {!staggered && (
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFillObject,
                  {
                    transform: [
                      {
                        translateX: shimmerX.interpolate({
                          inputRange: [-1, 2],
                          outputRange: [-HOME_WORDMARK_W, HOME_WORDMARK_W * 2],
                        }),
                      },
                    ],
                  },
                ]}
              >
                <LinearGradient
                  colors={['transparent', withAlpha(palette.ivoryWhite, 0.36), withAlpha(palette.ivoryWhite, 0.52), withAlpha(palette.ivoryWhite, 0.36), 'transparent']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={{ width: Math.round(HOME_WORDMARK_W * 0.5), height: '100%' }}
                />
              </Animated.View>
            )}
          </View>
        </View>

        {/* Tagline centered below the row */}
        <View style={{ marginTop: homeTaglineGap, alignItems: 'center' }}>
          <Text
            style={[
              styles.tagline,
              {
                fontSize: homeTaglineSize,
                letterSpacing: homeTaglineSpacing,
                lineHeight: Math.round(homeTaglineSize * 1.6),
                color: withAlpha(palette.accent, 0.92),
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.72}
            allowFontScaling={false}
          >
            {t('main.heroPrefix').toUpperCase()}
          </Text>
        </View>
      </View>
    );
  }

  // ─── LAUNCH: stacked layout (original, powers splash animation) ───────────
  return (
    <View style={styles.wrap}>
      {/* 1) Logo with ambient halo. */}
      <Animated.View
        style={{
          opacity: markOpacity,
          transform: [{ scale: markScale }],
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            width: effectiveMarkSize * BRAND_HALO.sizeMultiplier,
            height: effectiveMarkSize * BRAND_HALO.sizeMultiplier,
            opacity: BRAND_HALO.launchOpacity,
          }}
        >
          <Svg width="100%" height="100%">
            <Defs>
              <RadialGradient id="cx-lockup-halo" cx="50%" cy="50%" r="50%" fx="50%" fy="50%">
                <Stop offset="0%" stopColor={palette.accent} stopOpacity={BRAND_HALO.centerAlpha} />
                <Stop offset="55%" stopColor={palette.accent} stopOpacity={BRAND_HALO.centerAlpha * 0.3} />
                <Stop offset="100%" stopColor={palette.accent} stopOpacity={0} />
              </RadialGradient>
            </Defs>
            <Rect x="0" y="0" width="100%" height="100%" fill="url(#cx-lockup-halo)" />
          </Svg>
        </View>
        <CollexionisMark size={effectiveMarkSize} />
      </Animated.View>

      {/* 2) Title */}
      <Animated.View
        style={[
          styles.titleRow,
          {
            marginTop: wordmarkOffset,
            height: wordmarkRowHeight,
            opacity: titleOpacity,
            transform: [{ translateY: titleTranslateY }],
          },
        ]}
      >
        <View
          style={{
            width: wordmarkWidth,
            height: wordmarkHeight,
            overflow: 'hidden',
            marginLeft: 0,
          }}
        >
          <Image
            source={WORDMARK_ASSET}
            resizeMode="contain"
            style={styles.wordmarkImage}
          />
        </View>
      </Animated.View>

      {/* 3) Tagline */}
      <Animated.View
        style={{
          marginTop: taglineGap,
          width: taglineWidth,
          opacity: taglineOpacity,
          transform: [{ translateX: taglineTranslateX }],
        }}
      >
        <Text
          style={[...taglineTextStyle, { color: withAlpha(palette.accent, 0.92) }]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.72}
          allowFontScaling={false}
        >
          {t('main.heroPrefix').toUpperCase()}
        </Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wordmarkImage: {
    width: '100%',
    height: '100%',
  },
  tagline: {
    fontFamily: 'CormorantGaramond_700Bold',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
});
