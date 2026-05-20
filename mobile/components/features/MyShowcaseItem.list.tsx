import { buildListMarkerMetrics, getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { formatPublisherYearLine, getFeatureDensity, getFeatureScale } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { formatItemNumber } from '@/utils/format-item-number';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CachedImage } from '../ui/CachedImage';

export interface MyShowcaseItemListProps {
  id: string;
  number?: string | number;
  name?: string;
  nickname?: string;
  imageUrl?: string;
  tagName?: string;
  collectionName?: string;
  publisher?: string;
  year?: number;
  rarity?: string;
  condition?: string;
  estimatedValue?: number;
  currency?: string;
  offersCount: number;
  onToggle?: () => void;
  onRemove?: () => void;
  removing?: boolean;
}

export function MyShowcaseItemList({
  number,
  name,
  nickname,
  imageUrl,
  tagName,
  collectionName,
  publisher,
  year,
  rarity,
  condition,
  offersCount,
  onToggle,
  onRemove,
  removing = false,
}: MyShowcaseItemListProps) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();

  const density = getFeatureDensity(screenWidth);
  const isXs = density === 'xs';
  const isSm = density === 'sm';
  const scale = getFeatureScale(screenWidth);
  const mediaWidth = Math.round((isXs ? 74 : isSm ? 82 : 90) * scale);
  const titleSize = Math.round((isXs ? 13 : 14) * scale);
  const titleLineHeight = Math.round(titleSize * 1.12);
  const titleBlockMinHeight = titleLineHeight * 2;
  const metaSize = Math.round((isXs ? 10 : 10.5) * scale);
  const markerFontSize = Math.round((isXs ? 7 : isSm ? 8 : 9) * scale);
  const markerMetrics = buildListMarkerMetrics(mediaWidth, markerFontSize);
  const markerColors = getDefaultBrushColors(palette.card, palette.uiBadgeAccentText);
  const markerLabel = String(nickname || tagName || '').slice(0, 10);
  const normalizedNumber = formatItemNumber(number);
  const titleText = normalizedNumber ? `${normalizedNumber} - ${name || 'Sin nombre'}` : name || 'Sin nombre';
  const rightBlockWidth = Math.round((isXs ? 84 : isSm ? 90 : 98) * scale);
  const topMetaLine = collectionName || '—';
  const publisherYearLine = formatPublisherYearLine(publisher, year);

  return (
    <View
      style={[
        styles.container,
        {
          paddingLeft: 0,
          paddingRight: Math.round((isXs ? 10 : isSm ? 12 : 14) * scale),
          marginHorizontal: Math.round((isXs ? 10 : isSm ? 12 : 16) * scale),
          backgroundColor: withAlpha(palette.uiListBg, 0.88),
          borderColor: withAlpha(palette.uiListBorder, 0.9),
        },
      ]}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <Pressable onPress={onToggle} style={[styles.contentRow, { gap: Math.round(10 * scale), minHeight: mediaWidth }]}>
        <View style={[styles.mediaColumn, { width: mediaWidth, height: mediaWidth }]}>
          {imageUrl ? (
            <CachedImage source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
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

        <View
          style={[
            styles.infoColumn,
            {
              paddingVertical: 0,
              paddingLeft: Math.round((isXs ? 10 : 12) * scale),
              paddingRight: Math.round((isXs ? 8 : 10) * scale),
            },
          ]}
        >
          <View style={[styles.titleBlock, { minHeight: titleBlockMinHeight }]}>
            <Text
              style={[
                styles.name,
                {
                  color: palette.ivoryWhite,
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
          <Text style={[styles.meta, { color: palette.textSecondary, fontSize: metaSize }]} numberOfLines={1}>
            {topMetaLine}
          </Text>
          <Text style={[styles.meta, { color: palette.textSecondary, fontSize: metaSize }]} numberOfLines={1}>
            {publisherYearLine}
          </Text>
        </View>

        <View style={[styles.rightColumn, { minWidth: rightBlockWidth }]}>
          {offersCount > 0 ? (
            <View style={[styles.offersBadge, { backgroundColor: palette.uiBadgeAccentText, borderColor: palette.uiBadgeBorder }]}>
              <Text style={[styles.offersBadgeText, { color: palette.uiBadgeBg }]}>{offersCount}</Text>
            </View>
          ) : null}
          <Pressable
            onPress={onRemove}
            disabled={removing}
            style={({ pressed }) => [
              styles.removeButton,
              { marginTop: offersCount > 0 ? 4 : 0 },
              {
                borderColor: palette.uiListBorder,
                backgroundColor: withAlpha(palette.uiListHover, 0.25),
                opacity: pressed || removing ? 0.7 : 1,
              },
            ]}
          >
            <Text style={[styles.removeButtonText, { color: palette.ivoryWhite }]}>{removing ? 'Quitando...' : 'Quitar'}</Text>
          </Pressable>
        </View>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 16,
    borderWidth: 1,
    marginVertical: 4,
    overflow: 'hidden',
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
  titleBlock: {
    justifyContent: 'center',
  },
  name: {
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  meta: {
    fontSize: 11,
    marginTop: 2,
  },
  rightColumn: {
    minWidth: 84,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    marginLeft: 8,
    alignSelf: 'stretch',
  },
  offersBadge: {
    minWidth: 30,
    height: 30,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  offersBadgeText: {
    fontSize: 14,
    fontWeight: '700',
  },
  removeButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 6,
    marginTop: 4,
  },
  removeButtonText: {
    fontSize: 11,
    fontWeight: '700',
  },
});
