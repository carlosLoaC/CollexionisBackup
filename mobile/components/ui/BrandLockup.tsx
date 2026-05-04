import { useEffect, useRef } from 'react';
import { Animated, Easing, Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { BRAND_HALO } from '../../common/brand-depth';
import { computeLaunchBrandLockupMetrics } from '../../common/brand-lockup-metrics';
import { MOTION } from '../../common/motion';
import { withAlpha } from '../../constants/globals';
import { useI18n } from '../../contexts/I18nContext';
import { useThemePalette } from '../../hooks/use-theme-palette';
import { LinearGradient } from './AppLinearGradient';
import CollexionisMark from './CollexionisMark';

const WORDMARK_ASSET = require('../../assets/images/wordmark-tight.png');
const LOGO_ASSET = require('../../assets/images/logo-cx.transparent.png');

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
  /** External gate: when false shimmer does not run yet. */
  enableShimmer?: boolean;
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
  enableShimmer = true,
}: BrandLockupProps) {
  const { width: viewportWidth } = useWindowDimensions();
  const palette = useThemePalette();
  const { t } = useI18n();
  const shimmerIntensity = MOTION.SHIMMER_INTENSITY;

  // Animated values — driven ONLY when `staggered` is true.
  const markOpacity = useRef(new Animated.Value(staggered ? 0 : 1)).current;
  const markScale = useRef(new Animated.Value(staggered ? 0.84 : 1)).current;
  const titleOpacity = useRef(new Animated.Value(staggered ? 0 : 1)).current;
  const titleTranslateY = useRef(new Animated.Value(staggered ? 10 : 0)).current;
  const titleScale = useRef(new Animated.Value(staggered ? 0.96 : 1)).current;
  const taglineOpacity = useRef(new Animated.Value(staggered ? 0 : 1)).current;
  const taglineTranslateX = useRef(new Animated.Value(staggered ? -12 : 0)).current;
  const taglineWipe = useRef(new Animated.Value(staggered ? 0 : 1)).current;

  // Shimmer — premium single left-to-right sweep across both mark and
  // wordmark once lockup is settled (home) or once intro completes
  // (launch/main). `shimmerX`: -1 left (hidden) → 2 right (hidden).
  const shimmerX = useRef(new Animated.Value(-1)).current;

  // Shimmer entrance for home + launch variants.
  useEffect(() => {
    if (!enableShimmer) {
      shimmerX.setValue(-1);
      return;
    }

    shimmerX.setValue(-1);
    const launchDelay = 120;
    const delayMs = variant === 'launch' ? launchDelay : MOTION.SHIMMER_DELAY_MS;
    const shimmerDuration = variant === 'launch'
      ? Math.round(MOTION.SHIMMER_MS * 1.15)
      : MOTION.SHIMMER_MS;

    const timer = setTimeout(() => {
      Animated.timing(shimmerX, {
        toValue: 2,
        duration: shimmerDuration,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }).start();
    }, delayMs);

    return () => clearTimeout(timer);
  }, [enableShimmer, shimmerX, staggered, variant]);

  // Staggered entrance.
  useEffect(() => {
    if (!staggered) return;

    const anim = Animated.stagger(MOTION.STAGGER_STEP_MS, [
      // 1) logo
      Animated.parallel([
        Animated.timing(markOpacity, {
          toValue: 1,
          duration: MOTION.INTRO_MARK_MS,
          easing: Easing.out(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.spring(markScale, {
          toValue: 1,
          tension: 46,
          friction: 11,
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
          easing: Easing.out(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(titleScale, {
          toValue: 1,
          duration: MOTION.INTRO_TITLE_MS,
          easing: Easing.out(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
      // 3) tagline — tape-like left→right wipe
      Animated.parallel([
        Animated.timing(taglineOpacity, {
          toValue: 1,
          duration: MOTION.INTRO_TAGLINE_MS,
          easing: Easing.out(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(taglineTranslateX, {
          toValue: 0,
          duration: MOTION.INTRO_TAGLINE_MS,
          easing: Easing.out(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(taglineWipe, {
          toValue: 1,
          duration: MOTION.INTRO_TAGLINE_MS,
          easing: Easing.out(Easing.sin),
          useNativeDriver: false,
        }),
      ]),
    ]);

    anim.start();
    return () => anim.stop();
  }, [
    markOpacity, markScale, staggered,
    taglineOpacity, taglineTranslateX, taglineWipe,
    titleOpacity, titleScale, titleTranslateY,
  ]);

  // Locked proportions (same in both variants for pixel-identical morph).
  // The wordmark is the hero element: wide letter-spacing makes it read
  // with real gravitas instead of "apretado".
  const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
  // Available width for all lockup elements — aligned with form/content margins.
  const formAlignedWidth = clamp(Math.round(viewportWidth * 0.9), 300, 560);

  const launchMetrics = computeLaunchBrandLockupMetrics(viewportWidth, markSize);
  const wordmarkRowHeight = launchMetrics.wordmarkHeight;

  const taglineTextStyle = [
    styles.tagline,
    {
      fontSize: launchMetrics.taglineFontSize,
      letterSpacing: launchMetrics.taglineLetterSpacing,
      lineHeight: launchMetrics.taglineLineHeight,
    },
  ];

  // ─── HOME geometry: horizontal [mark][gap][wordmark] — each independently sized ──
  const WORDMARK_ASPECT = 646 / 50; // 12.92
  // Mark uses markSize directly — the morph anchor has already set the right value.
  const HOME_MARK_SIZE = markSize;
  const HOME_GAP = Math.max(8, Math.round(HOME_MARK_SIZE * 0.12));
  // Wordmark fills whatever horizontal space remains after mark + gap, up to formAlignedWidth.
  const HOME_WORDMARK_W = Math.max(120, formAlignedWidth - HOME_MARK_SIZE - HOME_GAP);
  const HOME_WORDMARK_H = Math.max(14, Math.round(HOME_WORDMARK_W / WORDMARK_ASPECT));
  const homeTaglineGap = Math.max(8, Math.round(HOME_MARK_SIZE * 0.18));
  // Tagline sized from wordmark width — its natural reference for horizontal rhythm.
  const homeTaglineSize = clamp(Math.round(HOME_WORDMARK_W * 0.028), 9, 13);
  const homeTaglineSpacing = clamp(homeTaglineSize * 0.18, 1.5, 2.5);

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
            {!staggered && (
              <MaskedView
                pointerEvents="none"
                style={[StyleSheet.absoluteFillObject, { width: HOME_MARK_SIZE, height: HOME_MARK_SIZE }]}
                maskElement={
                  <Image
                    source={LOGO_ASSET}
                    resizeMode="contain"
                    style={{ width: HOME_MARK_SIZE, height: HOME_MARK_SIZE }}
                  />
                }
              >
                <Animated.View
                  style={{
                    transform: [
                      {
                        translateX: shimmerX.interpolate({
                          inputRange: [-1, 2],
                          outputRange: [-HOME_MARK_SIZE, HOME_MARK_SIZE * 2],
                        }),
                      },
                    ],
                  }}
                >
                  <LinearGradient
                    colors={[
                      'transparent',
                      withAlpha(palette.ivoryWhite, Math.min(0.9, 0.24 * shimmerIntensity)),
                      withAlpha(palette.ivoryWhite, Math.min(0.9, 0.56 * shimmerIntensity)),
                      withAlpha(palette.ivoryWhite, Math.min(0.9, 0.24 * shimmerIntensity)),
                      'transparent',
                    ]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ width: Math.round(HOME_MARK_SIZE * 0.66), height: HOME_MARK_SIZE }}
                  />
                </Animated.View>
              </MaskedView>
            )}
          </View>

          <View style={{ width: HOME_GAP }} />

          {/* Wordmark image — sized to visually match mark cap-height */}
          <View style={{ width: HOME_WORDMARK_W, height: HOME_WORDMARK_H, overflow: 'hidden' }}>
            <Image source={WORDMARK_ASSET} resizeMode="contain" style={styles.wordmarkImage} />
            {/* Shimmer sweep — once after landing */}
            {!staggered && (
              <MaskedView
                pointerEvents="none"
                style={StyleSheet.absoluteFillObject}
                maskElement={<Image source={WORDMARK_ASSET} resizeMode="contain" style={styles.wordmarkImage} />}
              >
                <Animated.View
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
                    colors={[
                      'transparent',
                      withAlpha(palette.ivoryWhite, Math.min(0.9, 0.26 * shimmerIntensity)),
                      withAlpha(palette.ivoryWhite, Math.min(0.9, 0.58 * shimmerIntensity)),
                      withAlpha(palette.ivoryWhite, Math.min(0.9, 0.26 * shimmerIntensity)),
                      'transparent',
                    ]}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 0 }}
                    style={{ width: Math.round(HOME_WORDMARK_W * 0.5), height: '100%' }}
                  />
                </Animated.View>
              </MaskedView>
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
            width: markSize * BRAND_HALO.sizeMultiplier,
            height: markSize * BRAND_HALO.sizeMultiplier,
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
        <CollexionisMark size={markSize} />
        <MaskedView
          pointerEvents="none"
          style={[StyleSheet.absoluteFillObject, { width: markSize, height: markSize }]}
          maskElement={
            <Image
              source={LOGO_ASSET}
              resizeMode="contain"
              style={{ width: markSize, height: markSize }}
            />
          }
        >
          <Animated.View
            style={{
              transform: [
                {
                  translateX: shimmerX.interpolate({
                    inputRange: [-1, 2],
                    outputRange: [-markSize, markSize * 2],
                  }),
                },
              ],
            }}
          >
            <LinearGradient
              colors={[
                'transparent',
                withAlpha(palette.ivoryWhite, Math.min(0.9, 0.24 * shimmerIntensity)),
                withAlpha(palette.ivoryWhite, Math.min(0.9, 0.56 * shimmerIntensity)),
                withAlpha(palette.ivoryWhite, Math.min(0.9, 0.24 * shimmerIntensity)),
                'transparent',
              ]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={{ width: Math.round(markSize * 0.66), height: markSize }}
            />
          </Animated.View>
        </MaskedView>
      </Animated.View>

      {/* 2) Title */}
      <Animated.View
        style={[
          styles.titleRow,
          {
            marginTop: launchMetrics.wordmarkOffset,
            height: wordmarkRowHeight,
            opacity: titleOpacity,
            transform: [{ translateY: titleTranslateY }, { scale: titleScale }],
          },
        ]}
      >
        <View
          style={{
            width: launchMetrics.wordmarkWidth,
            height: launchMetrics.wordmarkHeight,
            overflow: 'hidden',
            marginLeft: 0,
          }}
        >
          <Image
            source={WORDMARK_ASSET}
            resizeMode="contain"
            style={styles.wordmarkImage}
          />
          <MaskedView
            pointerEvents="none"
            style={StyleSheet.absoluteFillObject}
            maskElement={<Image source={WORDMARK_ASSET} resizeMode="contain" style={styles.wordmarkImage} />}
          >
            <Animated.View
              style={[
                StyleSheet.absoluteFillObject,
                {
                  transform: [
                    {
                      translateX: shimmerX.interpolate({
                        inputRange: [-1, 2],
                        outputRange: [-launchMetrics.wordmarkWidth, launchMetrics.wordmarkWidth * 2],
                      }),
                    },
                  ],
                },
              ]}
            >
              <LinearGradient
                colors={[
                  'transparent',
                  withAlpha(palette.ivoryWhite, Math.min(0.9, 0.26 * shimmerIntensity)),
                  withAlpha(palette.ivoryWhite, Math.min(0.9, 0.58 * shimmerIntensity)),
                  withAlpha(palette.ivoryWhite, Math.min(0.9, 0.26 * shimmerIntensity)),
                  'transparent',
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ width: Math.round(launchMetrics.wordmarkWidth * 0.5), height: '100%' }}
              />
            </Animated.View>
          </MaskedView>
        </View>
      </Animated.View>

      {/* 3) Tagline */}
      <Animated.View
        style={{
          marginTop: launchMetrics.taglineGap,
          width: launchMetrics.taglineWidth,
          opacity: taglineOpacity,
          transform: [{ translateX: taglineTranslateX }],
        }}
      >
        <View style={styles.taglineRevealMask}>
          <Animated.View
            style={{
              width: taglineWipe.interpolate({
                inputRange: [0, 1],
                outputRange: [0, launchMetrics.taglineWidth],
              }),
              overflow: 'hidden',
            }}
          >
            <Text
              style={[...taglineTextStyle, { color: withAlpha(palette.accent, 0.92), width: launchMetrics.taglineWidth }]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.68}
              allowFontScaling={false}
            >
              {t('main.heroPrefix').toUpperCase()}
            </Text>
          </Animated.View>
        </View>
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
  taglineRevealMask: {
    width: '100%',
    overflow: 'hidden',
    alignItems: 'flex-start',
  },
  tagline: {
    fontFamily: 'CormorantGaramond_700Bold',
    textAlign: 'center',
    textTransform: 'uppercase',
  },
});
