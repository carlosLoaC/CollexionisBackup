import { buildListMarkerMetrics, getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { formatPublisherYearLine, getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { CardFinish } from '@/components/features/_shared/CardFinish';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { CachedImage } from '@/components/ui/CachedImage';
import { Fonts, withAlpha } from '@/constants/globals';
import { formatItemNumber } from '@/utils/format-item-number';
import { useThemePalette } from '@/hooks/use-theme-palette';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import {
  GestureResponderEvent,
  Image,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from 'react-native';

export interface MiVitrinaItemListProps {
  id: string;
  number?: string | number;
  name?: string;
  nickname?: string;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  rarity?: string;
  /** Currency code (e.g. "USD"). */
  priceCurrency?: string;
  /** Pre-formatted amount string (no currency), e.g. "1.200". */
  priceAmount?: string;
  /** Status icon representing the market type (sale / trade / auction / trading). */
  priceStatusIcon?: keyof typeof Ionicons.glyphMap | 'gavel';
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
}

export function MiVitrinaItemList({
  number,
  name,
  nickname,
  imageUrl,
  collectionName,
  manufacturer,
  year,
  rarity,
  priceCurrency,
  priceAmount,
  priceStatusIcon,
  onSelect,
  onLongPress,
  delayLongPress,
}: MiVitrinaItemListProps) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const density = getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, density);
  const isXs = metrics.isXs;
  const isSm = metrics.isSm;
  const scale = metrics.scale;
  const mediaWidth = metrics.mediaWidth;
  const rightBlockWidth = metrics.rightBlockNarrow;
  const titleSize = metrics.titleSize;
  const titleLineHeight = metrics.titleLineHeight;
  const titleBlockMinHeight = metrics.titleBlockMinHeight;
  const tagSize = metrics.tagSize;
  const metaSize = metrics.metaSize;
  const priceAmountSize = Math.round(titleSize * 1.15);
  const priceCurrencySize = Math.round(metaSize * 1.05);
  const iconSize = Math.round((isXs ? 18 : isSm ? 20 : 22) * scale);
  const normalizedNumber = formatItemNumber(number);
  const titleText = normalizedNumber ? `${normalizedNumber} - ${name || 'Sin nombre'}` : name || 'Sin nombre';
  const markerTextValue = String(nickname || '').trim().slice(0, 10);
  const markerFontSize = Math.round((isXs ? 7 : isSm ? 8 : 9) * scale);
  const markerMetrics = buildListMarkerMetrics(mediaWidth, markerFontSize);
  const markerColors = getDefaultBrushColors(palette.card, palette.uiBadgeAccentText);
  const topMetaLine = collectionName || '—';
  const bottomMetaLine = formatPublisherYearLine(manufacturer, year) || rarity || '—';

  return (
    <TouchableOpacity
      activeOpacity={0.7}
      style={[
        styles.container,
        {
          borderColor: withAlpha(palette.uiListBorder, 0.9),
          backgroundColor: withAlpha(palette.uiListBg, 0.88),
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
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <CardFinish variant="row" glintInset={mediaWidth + metrics.rowGap} />
      <View style={[styles.contentRow, { gap: metrics.rowGap, minHeight: mediaWidth }]}>
        <View style={[styles.mediaColumn, { width: mediaWidth, height: mediaWidth }]}>
          {imageUrl ? (
            <CachedImage source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={[styles.imageFallback, { backgroundColor: withAlpha(palette.uiListHover, 0.4) }]}>
              <Text style={[styles.imageFallbackText, { color: palette.textSecondary }]}>IMG</Text>
            </View>
          )}
          <View style={[styles.mediaOverlay, { backgroundColor: withAlpha(palette.obsidianBlack, 0.18) }]} />

          {markerTextValue ? (
            <ListBrushMarker
              label={markerTextValue}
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

        <View
          style={[
            styles.infoColumn,
            { paddingVertical: 0, paddingLeft: metrics.infoPadLeft, paddingRight: metrics.infoPadRight },
          ]}
        >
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
              {titleText}
            </Text>
          </View>
          <Text
            style={[styles.tag, { color: palette.collectorAccent, fontSize: tagSize }]}
            numberOfLines={1}
          >
            {topMetaLine}
          </Text>
          <Text
            style={[styles.meta, { color: palette.collectorTextMeta, fontSize: metaSize, marginTop: 2 }]}
            numberOfLines={1}
          >
            {bottomMetaLine}
          </Text>
        </View>

        <View style={[styles.priceColumn, { width: rightBlockWidth }]}>
          {priceStatusIcon ? (
            priceStatusIcon === 'gavel' ? (
              <MaterialCommunityIcons name="gavel" size={iconSize} color={palette.uiBadgeAccentText} />
            ) : (
              <Ionicons name={priceStatusIcon} size={iconSize} color={palette.uiBadgeAccentText} />
            )
          ) : null}
          {priceCurrency ? (
            <Text
              style={[
                styles.priceCurrency,
                {
                  color: palette.uiBadgeAccentText,
                  fontSize: priceCurrencySize,
                  marginTop: priceStatusIcon ? Math.round(2 * scale) : 0,
                },
              ]}
              numberOfLines={1}
            >
              {priceCurrency}
            </Text>
          ) : null}
          {priceAmount ? (
            <Text
              style={[
                styles.priceText,
                {
                  color: palette.uiBadgeAccentText,
                  fontSize: priceAmountSize,
                  marginTop: priceCurrency ? Math.round(1 * scale) : priceStatusIcon ? Math.round(2 * scale) : 0,
                },
              ]}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {priceAmount}
            </Text>
          ) : null}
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
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  tag: {
    fontWeight: '400',
  },
  meta: {
    fontWeight: '400',
  },
  priceColumn: {
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: 'auto',
  },
  priceText: {
    fontWeight: '700',
    letterSpacing: 0.2,
    textAlign: 'center',
  },
  priceCurrency: {
    fontWeight: '600',
    letterSpacing: 0.6,
    textAlign: 'center',
  },
});
