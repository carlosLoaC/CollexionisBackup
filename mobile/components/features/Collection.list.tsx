import { formatPublisherYearLine, getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { getStandardListLayoutContract } from '@/components/features/card-standard';
import { CardFinish } from '@/components/features/_shared/CardFinish';
import { buildListMarkerMetrics, getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandImage } from '@/components/ui/BrandImage';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useEffect, useRef, useState } from 'react';
import {
    Animated,
    GestureResponderEvent,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View
} from 'react-native';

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
  /** When the collection represents a wishlisted target (not owned), render
   *  an icon badge in the right block indicating advisor/agent tracking. */
  wishlistBadge?: 'advisor' | 'agent' | null;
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
  wishlistBadge = null,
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
  const markerFontSize = Math.round((isXs ? 7 : isSm ? 8 : 9) * scale);
  const markerTextValue = String(nickname || '').slice(0, 10);
  const markerMetricsBase = buildListMarkerMetrics(mediaWidth, markerFontSize);
  // Slightly wider than the base metric so 10-char nicknames stay airy,
  // while still occupying less image than before.
  const markerWidth = Math.max(52, Math.min(Math.round(markerMetricsBase.brushWidth * 1.18), 92));
  const markerColors = getDefaultBrushColors(palette.card, palette.uiBadgeAccentText);
  const clampedProgress = Math.max(0, Math.min(100, displayProgress));
  const progressBarWidth = Math.max(28, Math.round(rightBlockWidth * 0.72));
  const percentValue = Math.round(displayProgress);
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
          <BrandImage uri={imageUrl || null} variant="thumbnail" style={StyleSheet.absoluteFillObject} />
          <View style={[styles.mediaOverlay, { backgroundColor: withAlpha(palette.obsidianBlack, imageUrl ? 0.18 : 0.08) }]} />

          {markerLabel ? (
            <ListBrushMarker
              label={markerLabel}
              textColor={markerColors.textColor}
              brushColor={markerColors.brushColor}
              strokeColor={markerColors.strokeColor}
              fontSize={markerFontSize}
              lineHeight={markerMetricsBase.lineHeight}
              width={markerWidth}
              height={markerWidth}
            />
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
          {wishlistBadge ? (
            <View
              style={{
                paddingHorizontal: 8,
                paddingVertical: 6,
                borderRadius: 999,
                backgroundColor: withAlpha(palette.uiBadgeBg, 0.9),
                borderWidth: StyleSheet.hairlineWidth,
                borderColor: palette.uiBadgeBorder,
                flexDirection: 'row',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {wishlistBadge === 'agent' ? (
                <MaterialCommunityIcons name="incognito" size={Math.max(16, Math.round(titleSize * 0.95))} color={palette.collectorAccent} />
              ) : (
                <Ionicons name="megaphone" size={Math.max(16, Math.round(titleSize * 0.95))} color={palette.collectorAccent} />
              )}
            </View>
          ) : (
            <>
          {/* Porcentaje con jerarquía tipográfica: cifra dominante, % secundario */}
          <Text
            style={[
              styles.percentageBig,
              {
                color: palette.collectorAccent,
                fontFamily: Fonts.serifSemiBold || Fonts.serif,
                fontSize: Math.round(titleSize * 2.02),
                lineHeight: Math.round(titleSize * 1.95),
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.62}
          >
            {percentValue}
            <Text
              style={[
                styles.percentSuffix,
                {
                  color: withAlpha(palette.collectorAccent, 0.92),
                  fontFamily: Fonts.serifSemiBold || Fonts.serif,
                  fontSize: Math.round(titleSize * 1.15),
                  lineHeight: Math.round(titleSize * 1.2),
                },
              ]}
            >
              %
            </Text>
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
          <Text style={[styles.progress, { fontSize: Math.round(metaSize * 1.02) }]} numberOfLines={1}>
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
            </>
          )}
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
  mediaOverlay: {
    ...StyleSheet.absoluteFillObject,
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
    letterSpacing: 0.1,
  },
  percentSuffix: {
    fontWeight: '700',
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
