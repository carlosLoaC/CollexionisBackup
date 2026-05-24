import { getStandardListLayoutContract } from '@/components/features/card-standard';
import { formatPublisherYearLine, getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { CardFinish } from '@/components/features/_shared/CardFinish';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandImage } from '@/components/ui/BrandImage';
import { CachedImage } from '@/components/ui/CachedImage';
import { Fonts, withAlpha } from '@/constants/globals';
import { formatItemNumber } from '@/utils/format-item-number';
import { useThemePalette } from '@/hooks/use-theme-palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React, { useEffect, useRef } from 'react';
import {
    Animated,
    GestureResponderEvent,
    Image,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from 'react-native';

const ITEM_LIST_GRAY = {
  bg: '#6E6E6E',
  border: '#565656',
  imageBg: '#888888',
  imageBorder: '#626262',
  imageVeil: 'rgba(72, 72, 72, 0.52)',
  title: '#F2F2F2',
  secondary: '#E0E0E0',
  meta: '#C8C8C8',
  progress: '#EFEFEF',
};

export type ItemUserStatus = 'NONE' | 'OWNED' | 'MULTIPLE' | 'WISHLISTED';

export interface ItemListProps {
  id: string;
  number?: string | number;
  name?: string;
  nickname?: string;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  condition?: string;
  rarity?: string;
  userStatus?: ItemUserStatus;
  userCopies?: number;
  variantsCount?: number;
  isNew?: boolean;
  isTransitioning?: boolean;
  /** When the item represents a wishlisted target (not owned), render a
   *  small icon badge in the right block indicating advisor/agent tracking. */
  wishlistBadge?: 'advisor' | 'agent' | null;
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
  density?: 'xs' | 'sm' | 'md' | 'lg';
  /**
   * Empuja el contenido de la columna informativa hacia abajo en
   * "filas" lógicas (~1 fila ≈ una línea de meta). Útil para variantes
   * donde el bloque informativo debe respirar más desde el inicio.
   */
  infoLeadingRows?: number;
}

export function ItemList({
  number,
  name,
  nickname,
  imageUrl,
  collectionName,
  manufacturer,
  year,
  rarity,
  userStatus = 'NONE',
  userCopies = 0,
  variantsCount = 0,
  isNew = false,
  density = 'md',
  isTransitioning = false,
  wishlistBadge = null,
  onSelect,
  onLongPress,
  delayLongPress,
  infoLeadingRows = 0,
}: ItemListProps) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const isOwned = userStatus === 'OWNED' || userStatus === 'MULTIPLE';
  const densityResolved = density === 'lg' ? 'md' : density || getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, densityResolved);
  const standardLayout = getStandardListLayoutContract(metrics);
  const isXs = metrics.isXs;
  const isSm = metrics.isSm;

  // Animación de transición
  const glowAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (isTransitioning && isOwned) {
      // Pulso sutil en el brillo cuando se obtiene
      Animated.sequence([
        Animated.timing(glowAnim, {
          toValue: 1,
          duration: 300,
          useNativeDriver: true,
        }),
        Animated.timing(glowAnim, {
          toValue: 0,
          duration: 300,
          useNativeDriver: true,
        }),
      ]).start();
    }
  }, [isTransitioning, isOwned, glowAnim]);

  // NEW rows keep a pulsing highlight border so incoming copies are
  // discoverable at a glance.
  const scale = metrics.scale;
  const mediaWidth = metrics.mediaWidth;
  const rightBlockWidth = metrics.rightBlockNarrow;
  const titleSize = metrics.titleSize;
  const titleLineHeight = metrics.titleLineHeight;
  const titleBlockMinHeight = metrics.titleBlockMinHeight;
  const tagSize = metrics.tagSize;
  const metaSize = metrics.metaSize;
  const counterFontSize = Math.round((isXs ? 10 : 11) * scale);
  const counterHeight = Math.round((isXs ? 18 : 19) * scale);
  const counterMinWidth = Math.round((isXs ? 18 : 19) * scale);
  const counterPaddingX = Math.max(4, Math.round(5 * scale));
  const normalizedNumber = formatItemNumber(number);
  const titleText = normalizedNumber ? `${normalizedNumber} - ${name || 'Sin nombre'}` : name || 'Sin nombre';
  const topMetaLine = collectionName || '—';
  const bottomMetaLine = formatPublisherYearLine(manufacturer, year) || rarity || '—';
  const copiesValue = Math.max(0, userCopies);
  const hasCopies = isOwned && copiesValue > 0;
  // First copy = checkmark. Extra copies = numeric badge (×1, ×2, ...).
  const extraCopies = Math.max(0, copiesValue - 1);
  const copiesLabel = extraCopies > 0 ? `×${extraCopies}` : '✓';
  const variantsValue = Math.max(0, Math.trunc(Number(variantsCount) || 0));
  const hasVariants = variantsValue > 1;
  const variantsLabel = `${variantsValue}v`;
  const isFresh = isOwned && isNew;

  const freshPulseAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!isFresh) {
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
  }, [isFresh, freshPulseAnim]);

  const freshBorderOpacity = freshPulseAnim.interpolate({
    inputRange: [0, 1],
    outputRange: [0.55, 1],
  });

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={[
        styles.container,
        {
          borderColor: isFresh
            ? 'transparent'
            : isOwned
              ? withAlpha(palette.uiListBorder, 0.9)
              : ITEM_LIST_GRAY.border,
          backgroundColor: isOwned ? withAlpha(palette.uiListBg, 0.88) : ITEM_LIST_GRAY.bg,
          opacity: isOwned ? 1 : 0.5,
          paddingLeft: 0,
          paddingRight: metrics.containerPadRight,
          marginHorizontal: metrics.horizontalMargin,
          shadowColor: palette.collectorShadow,
        },
      ]}
      onPress={onSelect}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
    >
      <Animated.View
        style={[
          StyleSheet.absoluteFillObject,
          {
            opacity: glowAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [0.12, 0.24],
            }),
          },
        ]}
      >
        <LinearGradient
          colors={isOwned ? [withAlpha(palette.uiCardGlow, 0.12), 'transparent'] : ['rgba(0,0,0,0.14)', 'transparent']}
          start={{ x: 0.2, y: 0 }}
          end={{ x: 0.8, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      </Animated.View>
      {/* Premium depth (subtle row variant) */}
      {isOwned ? <CardFinish variant="row" glintInset={mediaWidth + metrics.rowGap} /> : null}
      <View style={[styles.contentRow, { gap: metrics.rowGap, minHeight: mediaWidth }]}>
        <View
          style={[
            styles.mediaColumn,
            {
              width: mediaWidth,
              height: mediaWidth,
              borderWidth: isOwned ? 0 : 1,
              borderColor: isOwned ? 'transparent' : ITEM_LIST_GRAY.imageBorder,
            },
          ]}
        >
          {imageUrl ? (
            <CachedImage source={{ uri: imageUrl }} style={[styles.image, !isOwned && styles.imageMuted]} resizeMode="cover" />
          ) : (
            <BrandImage uri={null} variant="thumbnail" style={StyleSheet.absoluteFillObject} />
          )}

          {isOwned ? <View style={[styles.mediaOverlay, { backgroundColor: withAlpha(palette.obsidianBlack, 0.18) }]} /> : null}

          {!isOwned ? (
            <View style={[styles.missingOverlay, { backgroundColor: ITEM_LIST_GRAY.imageVeil }]} />
          ) : null}
        </View>

        <View
          style={[
            styles.infoColumn,
            {
              paddingVertical: 0,
              paddingLeft: metrics.infoPadLeft,
              paddingRight: metrics.infoPadRight,
            },
          ]}
        >
          {infoLeadingRows > 0 ? (
            <View style={{ height: Math.round((metaSize + 6) * infoLeadingRows) }} />
          ) : null}
          <View style={{ minHeight: titleBlockMinHeight, justifyContent: 'center' }}>
            <Text
              style={[
                styles.name,
                {
                  color: isOwned ? palette.collectorTextHeading : ITEM_LIST_GRAY.title,
                  fontFamily: Fonts.serifSemiBold || Fonts.serif,
                  fontSize: titleSize,
                  lineHeight: titleLineHeight,
                },
              ]}
              numberOfLines={2}
            >
              {titleText}
              {hasVariants ? (
                <Text
                  style={{
                    color: isOwned ? palette.collectorAccent : ITEM_LIST_GRAY.secondary,
                    fontFamily: Fonts.serif,
                    fontSize: Math.round(titleSize * 0.78),
                    fontWeight: '500',
                  }}
                >
                  {`  (${variantsValue})`}
                </Text>
              ) : null}
            </Text>
          </View>

          <Text
            style={[
              styles.nickname,
              {
                color: isOwned ? palette.collectorAccent : ITEM_LIST_GRAY.secondary,
                fontSize: tagSize,
              },
            ]}
            numberOfLines={1}
          >
            {topMetaLine}
          </Text>

          <Text
            style={[
              styles.meta,
              {
                color: isOwned ? palette.collectorTextMeta : ITEM_LIST_GRAY.meta,
                fontSize: metaSize,
                marginTop: Math.max(2, Math.round(standardLayout.infoGap / 3)),
              },
            ]}
            numberOfLines={1}
          >
            {bottomMetaLine}
          </Text>
        </View>

        <View style={[styles.statsGrid, { width: rightBlockWidth }]}>
          {hasCopies ? (
            <View
              style={[
                styles.counterBadge,
                {
                  minWidth: counterMinWidth,
                  height: counterHeight,
                  paddingHorizontal: counterPaddingX,
                  backgroundColor: withAlpha(palette.uiBadgeBg, 0.9),
                  borderColor: palette.uiBadgeBorder,
                },
              ]}
            >
              <Text style={[styles.counterBadgeText, { color: palette.collectorAccent, fontSize: counterFontSize }]} numberOfLines={1}>
                {copiesLabel}
              </Text>
            </View>
          ) : null}
          {!hasCopies && wishlistBadge ? (
            <View
              style={[
                styles.counterBadge,
                {
                  minWidth: counterMinWidth,
                  height: counterHeight,
                  paddingHorizontal: counterPaddingX,
                  backgroundColor: withAlpha(palette.uiBadgeBg, 0.9),
                  borderColor: palette.uiBadgeBorder,
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'center',
                },
              ]}
            >
              {wishlistBadge === 'agent' ? (
                <MaterialCommunityIcons name="incognito" size={counterFontSize + 2} color={palette.collectorAccent} />
              ) : (
                <Ionicons name="megaphone" size={counterFontSize + 2} color={palette.collectorAccent} />
              )}
            </View>
          ) : null}
        </View>
      </View>
      {isFresh ? (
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
    shadowOpacity: 0.2,
    shadowRadius: 18,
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
  imageMuted: {
    opacity: 0.28,
  },
  missingOverlay: {
    ...StyleSheet.absoluteFillObject,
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
  nickname: {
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
  },
  progress: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  counterBadge: {
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBadgeText: {
    fontWeight: '700',
    textAlign: 'center',
  },
});
