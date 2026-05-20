import { formatPublisherYearLine, getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { getStandardListLayoutContract } from '@/components/features/card-standard';
import { CardFinish } from '@/components/features/_shared/CardFinish';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { CachedImage } from '@/components/ui/CachedImage';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    GestureResponderEvent,
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View
} from 'react-native';
import Svg, { Path } from 'react-native-svg';

export interface CollectionListProps {
  id: string;
  name: string;
  tagName?: string;
  nickname?: string;
  imageUrl?: string;
  manufacturer?: string;
  year?: number;
  copiesCount?: number;
  ownedItemsCount?: number;
  missingItemsCount?: number;
  totalItemsCount?: number;
  completionPercentage?: number;
  isNew?: boolean;
  isCollectionNew?: boolean;
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
  density?: 'xs' | 'sm' | 'md' | 'lg';
}

export function CollectionList({
  name,
  tagName,
  nickname,
  imageUrl,
  manufacturer,
  year,
  copiesCount = 0,
  ownedItemsCount = 0,
  missingItemsCount,
  totalItemsCount = 0,
  completionPercentage = 0,
  isNew = false,
  isCollectionNew = false,
  onSelect,
  onLongPress,
  delayLongPress,
  density = 'md',
}: CollectionListProps) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const densityResolved = density === 'lg' ? 'md' : density || getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, densityResolved);

  const progress = Math.round(Math.max(0, Math.min(100, completionPercentage || 0)));
  const safeTotalItems = Math.max(0, totalItemsCount || 0);
  const safeOwnedItems = Math.max(0, ownedItemsCount || 0);
  const safeCopies = Math.max(0, copiesCount || 0);

  const [displayProgress, setDisplayProgress] = useState(progress);
  const [displayOwnedItems, setDisplayOwnedItems] = useState(safeOwnedItems);
  const [displayTotalItems, setDisplayTotalItems] = useState(safeTotalItems);
  const [displayCopies, setDisplayCopies] = useState(safeCopies);
  const pulseAnim = useRef(new Animated.Value(0)).current;
  const prevOwnedRef = useRef(safeOwnedItems);
  const prevCopiesRef = useRef(safeCopies);

  useEffect(() => {
    const animateNumber = (
      from: number,
      to: number,
      setter: (value: number) => void,
      duration = 760,
    ) => {
      if (from === to) {
        setter(to);
        return () => undefined;
      }
      let frame = 0;
      const startedAt = Date.now();
      const tick = () => {
        const elapsed = Date.now() - startedAt;
        const t = Math.min(1, elapsed / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        setter(from + (to - from) * eased);
        if (t < 1) frame = requestAnimationFrame(tick);
      };
      frame = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(frame);
    };

    const stopProgress = animateNumber(displayProgress, progress, setDisplayProgress, 980);
    const stopOwned = animateNumber(displayOwnedItems, safeOwnedItems, setDisplayOwnedItems, 860);
    const stopTotal = animateNumber(displayTotalItems, safeTotalItems, setDisplayTotalItems, 860);
    const stopCopies = animateNumber(displayCopies, safeCopies, setDisplayCopies, 860);

    return () => {
      stopProgress();
      stopOwned();
      stopTotal();
      stopCopies();
    };
  }, [progress, safeOwnedItems, safeTotalItems, safeCopies]);

  useEffect(() => {
  if (safeOwnedItems > prevOwnedRef.current || safeCopies > prevCopiesRef.current) {
    Animated.sequence([
      Animated.timing(pulseAnim, { toValue: 1, duration: 340, useNativeDriver: true }),
      Animated.timing(pulseAnim, { toValue: 0, duration: 620, useNativeDriver: true }),
    ]).start();
  }
    prevOwnedRef.current = safeOwnedItems;
    prevCopiesRef.current = safeCopies;
  }, [safeOwnedItems, safeCopies, pulseAnim]);

  // Pulso vivo del borde mientras la colección esté marcada como NEW.
  const isFreshCollection = isCollectionNew || isNew;
  const freshPulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isFreshCollection) {
      freshPulseAnim.stopAnimation();
      freshPulseAnim.setValue(0);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(freshPulseAnim, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(freshPulseAnim, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [isFreshCollection, freshPulseAnim]);

  const freshBorderOpacity = freshPulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });

  const isXs = metrics.isXs;
  const isSm = metrics.isSm;
  const scale = metrics.scale;
  const standardLayout = getStandardListLayoutContract(metrics);
  const mediaWidth = metrics.mediaWidth;
  const rightBlockWidth = metrics.rightBlockWide;
  const titleSize = metrics.titleSize;
  const titleLineHeight = metrics.titleLineHeight;
  const titleBlockMinHeight = metrics.titleBlockMinHeight;
  const tagSize = metrics.tagSize;
  const metaSize = metrics.metaSize;
  const totalSize = metrics.tagSize;
  const markerFontSize = Math.round((isXs ? 7 : isSm ? 8 : 9) * scale);
  const markerTextValue = String(nickname || '').slice(0, 10);
  const markerLineHeight = Math.max(markerFontSize + 2, Math.round(markerFontSize * 1.1));
  const markerPadX = Math.max(6, Math.round(7 * scale));
  const markerBrushHeight = Math.max(30, Math.round(markerLineHeight + 10 * scale));
  const markerTenCharsSlotWidth = Math.round(markerFontSize * 0.58 * 10 + markerPadX * 2);
  // Keep it visibly elongated and anchored to the full right edge of the image.
  const markerBrushWidth = Math.max(markerTenCharsSlotWidth, Math.round(mediaWidth * 0.84));
  const markerStrokeWidth = Math.max(2.4, 2.4 * scale);
  const markerTop = Math.max(6, Math.round(8 * scale));
  const markerLeft = 0;
  const markerTextOffsetY = -2;
  const clampedProgress = Math.max(0, Math.min(100, displayProgress));
  const progressBarWidth = Math.max(28, Math.round(rightBlockWidth * 0.72));
  const percentLabel = `${Math.round(displayProgress)}%`;
  const markerLabel = markerTextValue;

  return (
    <TouchableOpacity
      activeOpacity={0.6}
      style={[
        styles.container,
        {
          paddingLeft: 0,
          paddingRight: metrics.containerPadRight,
          marginHorizontal: metrics.horizontalMargin,
        },
        {
          backgroundColor: withAlpha(palette.uiListBg, 0.88),
          borderColor: isFreshCollection ? 'transparent' : withAlpha(palette.uiListBorder, 0.9),
          shadowColor: palette.collectorShadow,
        },
      ]}
      onPress={onSelect}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      {/* Premium depth (subtle row variant) */}
      <CardFinish variant="row" glintInset={mediaWidth + metrics.rowGap} />
      <View style={[styles.contentRow, { gap: metrics.rowGap, minHeight: mediaWidth }]}>
        <View style={[styles.mediaColumn, { width: mediaWidth, height: mediaWidth }]}>
          {imageUrl ? (
            <>
              <CachedImage source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
              <View style={[styles.mediaOverlay, { backgroundColor: withAlpha(palette.obsidianBlack, 0.18) }]} />
            </>
          ) : (
            <View style={[styles.imageFallback, { backgroundColor: withAlpha(palette.uiListHover, 0.4) }]}>
              <Text style={[styles.imageFallbackText, { color: palette.textSecondary }]}>IMG</Text>
            </View>
          )}

          {markerLabel ? (
            <View style={[styles.markerAnchor, { top: markerTop, left: markerLeft }]}>
              <View style={[styles.markerBrush, { width: markerBrushWidth, minHeight: markerBrushHeight }]}>
                <Svg style={[styles.markerSvg, styles.markerSvgMirrored]} viewBox="0 0 300 80" preserveAspectRatio="none">
                  <Path
                    d="M10 30 C 16 22, 26 18, 38 20 L 248 20 C 266 20, 279 23, 292 28 L 292 42 C 279 47, 266 50, 248 50 L 40 50 C 27 53, 18 50, 10 43 C 6 39, 6 34, 10 30 Z"
                    fill={withAlpha(palette.uiBadgeAccentText, 0.92)}
                  />
                  <Path
                    d="M20 22 C 48 15, 76 24, 106 19 C 136 14, 168 24, 200 19 C 226 16, 252 21, 282 26"
                    stroke={withAlpha(palette.uiBadgeAccentText, 0.68)}
                    strokeWidth={markerStrokeWidth}
                    strokeLinecap="round"
                    fill="none"
                  />
                  <Path
                    d="M18 55 C 48 63, 78 52, 108 58 C 138 64, 170 53, 202 58 C 228 61, 254 56, 282 50"
                    stroke={withAlpha(palette.uiBadgeAccentText, 0.7)}
                    strokeWidth={markerStrokeWidth}
                    strokeLinecap="round"
                    fill="none"
                  />
                </Svg>
                <View
                  style={[
                    styles.markerTextCenter,
                    { width: markerTenCharsSlotWidth, transform: [{ translateY: markerTextOffsetY }] },
                  ]}
                >
                  <Text
                    style={[
                      styles.markerText,
                      {
                        color: palette.card,
                        fontSize: markerFontSize,
                        lineHeight: markerLineHeight,
                      },
                    ]}
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.78}
                    ellipsizeMode="clip"
                  >
                    {markerLabel}
                  </Text>
                </View>
              </View>
            </View>
          ) : null}
        </View>

        <View style={[styles.infoColumn, { paddingVertical: 0, paddingLeft: Math.round((isXs ? 10 : 12) * scale), paddingRight: Math.round((isXs ? 8 : 10) * scale) }]}>
          <View style={{ minHeight: titleBlockMinHeight, justifyContent: 'center' }}>
            <Text
              style={[
                styles.name,
                {
                  color: palette.collectorTextHeading,
                  fontFamily: Fonts.serifSemiBold || Fonts.serif,
                  fontSize: titleSize,
                  lineHeight: titleLineHeight,
                },
              ]}
              numberOfLines={2}
            >
              {name}
            </Text>
          </View>
          <Text
            style={[
              styles.tag,
              {
                color: palette.collectorAccent,
                fontSize: tagSize,
              },
            ]}
            numberOfLines={1}
          >
            {tagName || '—'}
          </Text>
          <Text
            style={[
              styles.meta,
              {
                color: palette.collectorTextMeta,
                fontSize: metaSize,
                marginTop: Math.max(2, Math.round(standardLayout.infoGap / 3)),
              },
            ]}
            numberOfLines={1}
          >
            {formatPublisherYearLine(manufacturer, year)}
          </Text>
        </View>

        <Animated.View
          style={[
            styles.statsGrid,
            {
              width: rightBlockWidth,
              gap: Math.max(4, Math.round(5 * scale)),
              paddingRight: Math.round((isXs ? 4 : 6) * scale),
              transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.035] }) }],
            },
          ]}
        >
          {/* Porcentaje grande, dominante visual */}
          <Text
            style={[
              styles.percentageBig,
              {
                color: palette.collectorAccent,
                fontFamily: Fonts.serifSemiBold || Fonts.serif,
                fontSize: Math.round(titleSize * 2.1),
                lineHeight: Math.round(titleSize * 2.1),
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.6}
          >
            {percentLabel}
          </Text>

          {/* Barra de progreso (orden canónico: %, barra, contadores) */}
          <View style={[styles.progressBarTrack, { width: progressBarWidth, backgroundColor: palette.uiProgressTrack }]}>
            <LinearGradient
              colors={[withAlpha(palette.uiProgressEnd, 0.74), withAlpha(palette.uiProgressStart, 0.94)]}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 0 }}
              style={[styles.progressBarFill, { width: `${clampedProgress}%` }]}
            />
          </View>

          {/* Contadores debajo del % y barra */}
          <Text style={[styles.progress, { fontSize: Math.round(metaSize * 1.05) }]} numberOfLines={1}>
            <Text style={{ color: palette.collectorAccent, fontWeight: '700' }}>{Math.round(displayOwnedItems)}</Text>
            <Text style={{ color: palette.ivoryWhite }}>{'/'}</Text>
            <Text style={{ color: palette.ivoryWhite }}>{Math.round(displayTotalItems)}</Text>
            {Math.round(displayCopies) > 0 ? <Text style={{ color: palette.collectorTextMeta }}>{'/'}</Text> : null}
            {Math.round(displayCopies) > 0 ? <Text style={{ color: palette.collectorTextMeta }}>{Math.round(displayCopies)}</Text> : null}
          </Text>

          <Animated.View
            pointerEvents="none"
            style={[
              styles.statsPulse,
              {
                backgroundColor: withAlpha(palette.pastelGold, 0.24),
                opacity: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [0, 0.38] }),
                transform: [{ scale: pulseAnim.interpolate({ inputRange: [0, 1], outputRange: [1, 1.08] }) }],
              },
            ]}
          />
        </Animated.View>
      </View>
      {isFreshCollection ? (
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFillObject,
            {
              borderRadius: 16,
              borderWidth: 1,
              borderColor: palette.collectorAccent,
              opacity: freshBorderOpacity,
            },
          ]}
        />
      ) : null}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    marginVertical: 6,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 20,
    elevation: 5,
  },
  contentRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mediaColumn: {
    alignSelf: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  mediaOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  markerAnchor: {
    position: 'absolute',
    top: 7,
    left: 0,
  },
  markerBrush: {
    minWidth: 64,
    minHeight: 30,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 0,
  },
  markerSvg: {
    ...StyleSheet.absoluteFillObject,
  },
  markerSvgMirrored: {
    transform: [{ scaleX: -1 }],
  },
  markerTextCenter: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
  },
  markerText: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: Fonts.serifSemiBold || Fonts.serif,
    letterSpacing: 0.15,
    marginVertical: 0,
    lineHeight: 14,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    width: '100%',
  },
  imageFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageFallbackText: {
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  infoColumn: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  tag: {
    fontSize: 12,
    fontWeight: '400',
  },
  meta: {
    fontSize: 11,
    fontWeight: '400',
  },
  statsGrid: {
    width: 140,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto',
    position: 'relative',
  },
  progress: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  percentage: {
    fontSize: 12,
    fontWeight: '700',
  },
  percentageBig: {
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.4,
  },
  progressBarTrack: {
    height: 4,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    borderRadius: 999,
  },
  statsPulse: {
    position: 'absolute',
    left: -4,
    right: -4,
    top: -4,
    bottom: -4,
    borderRadius: 12,
  },
});
