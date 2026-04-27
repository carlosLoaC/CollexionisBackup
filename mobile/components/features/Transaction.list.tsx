import { buildListMarkerMetrics, getDefaultBrushColors, ListBrushMarker } from '@/components/features/ListBrushMarker';
import { getFeatureDensity, getFeatureScale } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import React from 'react';
import { Image, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

export interface TransactionListProps {
  type: 'collection' | 'item';
  name: string;
  tagOrCollection?: string;
  itemNumber?: string;
  completion?: number;
  direction: 'sender' | 'receiver';
  status: string;
  canConfirm?: boolean;
  onConfirm?: () => void;
  imageUrl?: string;
}

export function TransactionList({
  type,
  name,
  tagOrCollection,
  itemNumber,
  completion,
  direction,
  status,
  canConfirm = false,
  onConfirm,
  imageUrl,
}: TransactionListProps) {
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
  const rightBlockWidth = Math.round((isXs ? 92 : isSm ? 98 : 104) * scale);
  const markerFontSize = Math.round((isXs ? 7 : isSm ? 8 : 9) * scale);
  const markerMetrics = buildListMarkerMetrics(mediaWidth, markerFontSize);
  const markerColors = getDefaultBrushColors(palette.card, palette.uiBadgeAccentText);
  const markerLabel = String(status || '').slice(0, 10) || 'PENDIENTE';
  const buttonLabel = direction === 'sender' ? 'Confirmar entrega' : 'Confirmar recepcion';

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
            <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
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
            right={0}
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
              {type === 'item' && itemNumber ? `${itemNumber} · ${name}` : name}
            </Text>
          </View>

          <Text style={[styles.meta, { color: palette.collectorTextMeta, fontSize: metaSize }]} numberOfLines={1}>
            {tagOrCollection || '—'}
            {type === 'collection' && Number.isFinite(Number(completion)) ? ` · ${Math.round(Number(completion))}%` : ''}
          </Text>

          <Text style={[styles.meta, { color: palette.collectorAccent, fontSize: metaSize }]} numberOfLines={1}>
            {status}
          </Text>
        </View>

        <View style={[styles.rightColumn, { minWidth: rightBlockWidth }]}>
          {canConfirm ? (
            <Pressable
              onPress={onConfirm}
              style={({ pressed }) => [
                styles.confirmButton,
                {
                  backgroundColor: palette.uiBadgeBg,
                  borderColor: palette.collectorBorderSoft,
                  opacity: pressed ? 0.75 : 1,
                },
              ]}
            >
              <Text style={[styles.confirmText, { color: palette.collectorAccent }]}>{buttonLabel}</Text>
            </Pressable>
          ) : (
            <Text style={[styles.lockedText, { color: palette.collectorTextMeta }]}>Confirmada</Text>
          )}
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
  },
  confirmButton: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  confirmText: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  lockedText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
