import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { buildListMarkerMetrics, getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { Ionicons } from '@expo/vector-icons';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React from 'react';
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from 'react-native';
import { CachedImage } from '../ui/CachedImage';

export interface OfferListProps {
  id: string;
  targetType: 'collection' | 'item';
  targetName: string;
  targetTag?: string;
  targetNumber?: string;
  targetCollectionName?: string;
  targetCompletion?: number;
  targetImageUrl?: string;
  offerType: 'EXCHANGE' | 'PURCHASE' | 'BID' | 'GIFT' | string;
  status: string;
  offeredCount?: number;
  offeredAmount?: number;
  currency?: string;
  locale?: string;
  createdAt?: string;
  onPress?: () => void;
}

export function OfferList({
  targetType,
  targetName,
  targetTag,
  targetNumber,
  targetCollectionName,
  targetCompletion,
  targetImageUrl,
  offerType,
  status,
  offeredCount = 0,
  offeredAmount,
  currency = 'USD',
  locale = 'es',
  createdAt,
  onPress,
}: OfferListProps) {
    const normalizedTargetNumber = (() => {
      const raw = String(targetNumber || '').trim().replace(/^#/, '');
      if (!raw) return undefined;
      if (/^\d+$/.test(raw)) return raw.padStart(3, '0');
      return raw;
    })();

  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();

  const density = getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, density);
  const isXs = metrics.isXs;
  const isSm = metrics.isSm;
  const scale = metrics.scale;
  const mediaWidth = metrics.mediaWidth;
  const titleSize = metrics.titleSize;
  const titleLineHeight = metrics.titleLineHeight;
  const titleBlockMinHeight = metrics.titleBlockMinHeight;
  const metaSize = metrics.metaSize;
  const rightBlockWidth = metrics.rightBlockWide;
  const markerFontSize = Math.round((isXs ? 7 : isSm ? 8 : 9) * scale);
  const markerMetrics = buildListMarkerMetrics(mediaWidth, markerFontSize);
  const markerColors = getDefaultBrushColors(palette.card, palette.uiBadgeAccentText);
  const markerLabel = String(offerType || '').slice(0, 10);

  const actionIcon =
    offerType === 'PURCHASE'
      ? 'card'
      : offerType === 'BID'
        ? 'cash'
        : offeredAmount && offeredAmount > 0
          ? 'swap-horizontal'
          : 'repeat';

  const amountLabel = Number.isFinite(Number(offeredAmount)) && Number(offeredAmount) > 0
    ? new Intl.NumberFormat(locale || 'es', { style: 'currency', currency, maximumFractionDigits: 2 }).format(Number(offeredAmount))
    : null;

  void offeredCount;

  const titleLine = targetType === 'item'
    ? `${normalizedTargetNumber ? `${normalizedTargetNumber} - ` : ''}${targetName || 'Item'}`
    : (targetName || 'Coleccion');

  const metaLine = targetType === 'collection'
    ? `${targetTag || 'Sin tag'} · ${Math.max(0, Math.min(100, Math.round(targetCompletion || 0)))}%`
    : (targetCollectionName || 'Sin coleccion');

  return (
    <TouchableOpacity
      activeOpacity={0.75}
      onPress={onPress}
      style={[
        styles.container,
        {
          paddingLeft: 0,
          paddingRight: metrics.containerPadRight,
          marginHorizontal: metrics.horizontalMargin,
        },
        {
          backgroundColor: withAlpha(palette.uiListBg, 0.88),
          borderColor: withAlpha(palette.uiListBorder, 0.9),
          shadowColor: palette.collectorShadow,
        },
      ]}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={[styles.contentRow, { gap: metrics.rowGap, minHeight: mediaWidth }]}
      >
      <View style={[styles.mediaColumn, { width: mediaWidth, height: mediaWidth }]}>
        {targetImageUrl ? (
          <CachedImage source={{ uri: targetImageUrl }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.imageFallback, { backgroundColor: withAlpha(palette.uiListHover, 0.4) }]}>
            <Text style={[styles.imageFallbackText, { color: palette.textSecondary }]}>IMG</Text>
          </View>
        )}
        <View style={[styles.mediaOverlay, { backgroundColor: withAlpha(palette.obsidianBlack, 0.18) }]} />

        {markerLabel ? (
          <ListBrushMarker
            label={markerLabel}
            textColor={markerColors.textColor}
            brushColor={markerColors.brushColor}
            strokeColor={markerColors.strokeColor}
            fontSize={markerFontSize}
            lineHeight={markerMetrics.lineHeight}
            top={Math.max(6, Math.round(8 * scale))}
            left={0}
            width={markerMetrics.brushWidth}
            height={markerMetrics.height}
          />
        ) : null}
      </View>

      <View style={styles.infoColumn}>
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
            {titleLine}
          </Text>
        </View>
        <Text style={[styles.meta, { color: palette.collectorTextMeta, fontSize: metaSize }]} numberOfLines={1}>
          {metaLine}
        </Text>
        <Text style={[styles.meta, { color: palette.collectorAccent, fontSize: metaSize }]} numberOfLines={1}>
          {offerType} · {status}
        </Text>
      </View>

      <View style={[styles.rightColumn, { minWidth: rightBlockWidth }]}>
        {amountLabel ? <Text style={[styles.amount, { color: palette.collectorAccent }]} numberOfLines={1}>{amountLabel}</Text> : null}
        <View style={styles.dateIconRow}>
          <Ionicons name={actionIcon as any} size={17} color={palette.collectorAccent} />
          {createdAt ? <Text style={[styles.date, { color: palette.collectorTextMeta }]}>{new Date(createdAt).toLocaleDateString()}</Text> : null}
        </View>
      </View>
      </View>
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
    alignItems: 'stretch',
    paddingVertical: 0,
  },
  mediaColumn: {
    width: 60,
    alignSelf: 'stretch',
    position: 'relative',
    overflow: 'hidden',
  },
  image: {
    ...StyleSheet.absoluteFillObject,
  },
  mediaOverlay: {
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
  meta: {
    fontSize: 11,
  },
  rightColumn: {
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 2,
  },
  dateIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  amount: {
    fontSize: 11,
    fontWeight: '700',
  },
  date: {
    fontSize: 10,
  },
});
