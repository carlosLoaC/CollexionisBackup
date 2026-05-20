import { getFeatureDensity, getFeatureScale } from '@/components/features/feature-layout';
import { buildListMarkerMetrics, getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { CachedImage } from '../ui/CachedImage';

export interface TransferListProps {
  type: 'collection' | 'item';
  name: string;
  tagOrCollection?: string;
  itemNumber?: string;
  completion?: number;
  previousOwnerLabel: string;
  nextOwnerLabel: string;
  direction: 'sent' | 'received';
  dateLabel?: string;
  imageUrl?: string;
}

export function TransferList({
  type,
  name,
  tagOrCollection,
  itemNumber,
  completion,
  previousOwnerLabel,
  nextOwnerLabel,
  direction,
  dateLabel,
  imageUrl,
}: TransferListProps) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const density = getFeatureDensity(screenWidth);
  const isXs = density === 'xs';
  const isSm = density === 'sm';
  const scale = getFeatureScale(screenWidth);
  const mediaWidth = Math.round((isXs ? 74 : isSm ? 82 : 90) * scale);
  const titleSize = Math.round((isXs ? 13 : 14) * scale);
  const titleLineHeight = Math.round(titleSize * 1.22);
  const titleBlockMinHeight = titleLineHeight * 2;
  const metaSize = Math.round((isXs ? 10 : 11) * scale);
  const rightBlockWidth = Math.round((isXs ? 72 : isSm ? 80 : 88) * scale);
  const markerFontSize = Math.round((isXs ? 7 : isSm ? 8 : 9) * scale);
  const markerMetrics = buildListMarkerMetrics(mediaWidth, markerFontSize);
  const markerColors = getDefaultBrushColors(palette.card, palette.uiBadgeAccentText);
  const ownerLine = direction === 'sent' ? `Nuevo dueño: ${nextOwnerLabel}` : `Dueño anterior: ${previousOwnerLabel}`;
  const markerLabel = direction === 'received' ? 'RECIBIDA' : 'ENTREGADA';

  const normalizedItemNumber = (() => {
    const raw = String(itemNumber || '').trim().replace(/^#/, '');
    if (!raw) return undefined;
    if (/^\d+$/.test(raw)) return raw.padStart(3, '0');
    return raw;
  })();

  return (
    <View
      style={[
        styles.container,
        {
          paddingLeft: 0,
          paddingRight: Math.round((isXs ? 10 : isSm ? 12 : 14) * scale),
          marginHorizontal: Math.round((isXs ? 10 : isSm ? 12 : 16) * scale),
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
      <View style={[styles.contentRow, { gap: Math.round(10 * scale), minHeight: mediaWidth }]}>
      <View style={[styles.mediaColumn, { width: mediaWidth, height: mediaWidth }]}>
        {imageUrl ? (
          <CachedImage source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
        ) : (
          <View style={[styles.imageFallback, { backgroundColor: withAlpha(palette.uiListHover, 0.4) }]}>
            <Text style={[styles.imageFallbackText, { color: palette.textSecondary }]}>IMG</Text>
          </View>
        )}
        <View style={[styles.mediaOverlay, { backgroundColor: withAlpha(palette.obsidianBlack, 0.18) }]} />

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
            {type === 'item' && normalizedItemNumber ? `${normalizedItemNumber} · ${name}` : name}
          </Text>
        </View>
        <Text style={[styles.meta, { color: palette.collectorTextMeta, fontSize: metaSize }]} numberOfLines={1}>
          {tagOrCollection || '—'}
          {type === 'collection' && Number.isFinite(Number(completion)) ? ` · ${Math.round(Number(completion))}%` : ''}
        </Text>
        <Text style={[styles.meta, { color: palette.collectorTextMeta, fontSize: metaSize }]} numberOfLines={1}>{ownerLine}</Text>
      </View>

      <View style={[styles.rightColumn, { minWidth: rightBlockWidth }]}>
        <Text
          style={[
            styles.direction,
            {
              color: direction === 'received' ? palette.collectorSuccess : palette.collectorAccent,
            },
          ]}
        >
          {direction === 'received' ? 'Recibida' : 'Entregada'}
        </Text>
        {dateLabel ? <Text style={[styles.date, { color: palette.collectorTextMeta }]}>{dateLabel}</Text> : null}
      </View>
      </View>
    </View>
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
  direction: {
    fontSize: 11,
    fontWeight: '700',
  },
  date: {
    fontSize: 10,
  },
});
