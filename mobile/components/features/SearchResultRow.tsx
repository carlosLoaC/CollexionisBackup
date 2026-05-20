import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { withAlpha } from '@/constants/globals';
import { Ionicons } from '@expo/vector-icons';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { CachedImage } from '../ui/CachedImage';

type SearchResultRowProps = {
  title: string;
  subtitle?: string;
  meta?: string;
  imageUrl?: string;
  placeholderText: string;
  avatar?: boolean;
  onPress?: () => void;
  actionLabel?: string;
  onActionPress?: () => void;
  actionLoading?: boolean;
  actionVariant?: 'primary' | 'success';
  actionDisabled?: boolean;
};

export function SearchResultRow({
  title,
  subtitle,
  meta,
  imageUrl,
  placeholderText,
  avatar = false,
  onPress,
  actionLabel,
  onActionPress,
  actionLoading = false,
  actionVariant = 'primary',
  actionDisabled = false,
}: SearchResultRowProps) {
  const palette = useThemePalette();
  const { width } = useWindowDimensions();
  const density = getFeatureDensity(width);
  const metrics = getFeatureListMetrics(width, density);
  const scale = Math.max(0.88, Math.min(1.24, metrics.scale));
  const mediaSize = avatar ? Math.round(54 * scale) : metrics.mediaWidth;
  const rowHeight = mediaSize;
  const mediaRadius = avatar ? 24 : 0;

  return (
    <TouchableOpacity
      activeOpacity={0.72}
      onPress={onPress}
      style={[
        styles.container,
        {
          backgroundColor: withAlpha(palette.uiListBg, 0.88),
          borderColor: withAlpha(palette.uiListBorder, 0.9),
          marginHorizontal: 0,
        },
      ]}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <View style={[styles.contentRow, { minHeight: rowHeight, height: rowHeight, paddingRight: metrics.containerPadRight, gap: metrics.rowGap }]}>
        <View
          style={[
            styles.mediaWrap,
            {
              width: mediaSize,
              height: mediaSize,
              borderRadius: mediaRadius,
              borderColor: withAlpha(palette.uiListBorder, 0.6),
              borderWidth: avatar ? 1 : 0,
            },
          ]}
        >
          {imageUrl ? (
            <CachedImage source={{ uri: imageUrl }} style={[styles.image, { borderRadius: mediaRadius }]} resizeMode="cover" />
          ) : (
            <View style={[styles.placeholder, { borderRadius: mediaRadius, backgroundColor: withAlpha(palette.obsidianBlack, 0.42) }]}>
              <Text style={[styles.placeholderText, { color: palette.textSecondary }]} numberOfLines={1}>
                {placeholderText}
              </Text>
            </View>
          )}
        </View>

        <View style={[styles.infoCol, { marginLeft: Math.round(metrics.infoPadLeft) }]}>
          <Text style={[styles.title, { color: palette.ivoryWhite, fontSize: metrics.titleSize, lineHeight: metrics.titleLineHeight }]} numberOfLines={1}>
            {title}
          </Text>
          {subtitle ? (
            <Text style={[styles.subtitle, { color: palette.uiBadgeAccentText, fontSize: metrics.tagSize }]} numberOfLines={1}>
              {subtitle}
            </Text>
          ) : null}
          {meta ? (
            <Text style={[styles.meta, { color: palette.textSecondary, fontSize: metrics.metaSize }]} numberOfLines={1}>
              {meta}
            </Text>
          ) : null}
        </View>

        {actionLabel && onActionPress ? (
          <TouchableOpacity
            activeOpacity={0.86}
            disabled={actionLoading || actionDisabled}
            style={[
              styles.actionButton,
              {
                backgroundColor:
                  actionVariant === 'success'
                    ? withAlpha(palette.collectorSuccess, 0.2)
                    : withAlpha(palette.uiBadgeAccentText, 0.92),
                borderColor:
                  actionVariant === 'success'
                    ? withAlpha(palette.collectorSuccess, 0.55)
                    : withAlpha(palette.uiBadgeAccentText, 0.72),
                marginLeft: Math.max(6, Math.round(metrics.infoPadRight - 2)),
                shadowColor: withAlpha(palette.obsidianBlack, 0.55),
                opacity: actionLoading || actionDisabled ? 0.82 : 1,
              },
            ]}
            onPress={(event) => {
              event.stopPropagation();
              onActionPress();
            }}
          >
            {actionLoading ? (
              <Ionicons name="time-outline" size={14} color={palette.card} />
            ) : (
              <Text
                style={[
                  styles.actionText,
                  {
                    color:
                      actionVariant === 'success' ? palette.collectorSuccess : palette.card,
                  },
                ]}
              >
                {actionLabel}
              </Text>
            )}
          </TouchableOpacity>
        ) : null}
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 16,
    overflow: 'hidden',
  },
  contentRow: {
    minHeight: 84,
    flexDirection: 'row',
    alignItems: 'stretch',
    paddingLeft: 0,
    paddingRight: 12,
    paddingVertical: 0,
    overflow: 'hidden',
    gap: 10,
  },
  mediaWrap: {
    width: 52,
    height: 52,
    borderWidth: 0,
    overflow: 'hidden',
    flexShrink: 0,
  },
  image: {
    width: '100%',
    height: '100%',
  },
  placeholder: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  placeholderText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
    fontWeight: '600',
  },
  meta: {
    marginTop: 2,
    fontSize: 11,
  },
  actionButton: {
    minWidth: 86,
    height: 34,
    borderWidth: 1,
    borderRadius: 11,
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 0,
    alignItems: 'center',
    justifyContent: 'center',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.16,
    shadowRadius: 6,
    elevation: 2,
  },
  actionText: {
    fontSize: 11.5,
    fontWeight: '700',
    letterSpacing: 0.18,
  },
});
