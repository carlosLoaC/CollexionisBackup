import { getFeatureDensity, getFeatureScale } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { WikiRecentTemplateEntry } from '@collexionis/lib';
import { ThemedText } from '@/components/ui/themed-text';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { GestureResponderEvent, Image, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';

function safeText(value: unknown): string {
  const text = String(value ?? '').trim();
  return text || '—';
}

function normalizeNumberPrefix(name: string): string {
  return name.replace(/^(\d{1,3})(\s*[-.:#]\s*)/, (_, rawNum: string, separator: string) => {
    return `${rawNum.padStart(3, '0')}${separator}`;
  });
}

function resolveTitleAndDependency(entry: WikiRecentTemplateEntry): { title: string; dependency: string } {
  const name = safeText(entry.name);

  if (entry.entityType === 'collection') {
    const dependency = safeText(entry.publisherName || entry.raw && (entry.raw as any)?.tagName || 'Sin dependencia');
    return { title: name, dependency: `de ${dependency}` };
  }

  if (entry.entityType === 'item') {
    const withNumber = entry.number ? `${String(entry.number).padStart(3, '0')}-${name}` : name;
    const dependency = safeText(entry.collectionName || entry.publisherName || 'Sin colección');
    return { title: normalizeNumberPrefix(withNumber), dependency: `de ${dependency}` };
  }

  const versionCode = safeText(entry.versionCode || 'Version');
  const dependency = safeText(entry.itemName || entry.collectionName || 'Sin item');
  return { title: `${versionCode} · ${name}`, dependency: `de ${dependency}` };
}

function resolveAuditSummary(entry: WikiRecentTemplateEntry): string {
  const raw = entry.raw as Record<string, unknown> | undefined;
  const rawFieldName = safeText(raw?.fieldName).toLowerCase();
  const rawEvent = safeText(raw?.eventType || raw?.changeType || raw?.auditType);

  const action = rawEvent !== '—'
    ? rawEvent.replace(/_/g, ' ').toLowerCase()
    : 'actualizacion';

  if (rawFieldName !== '—') {
    return `${action} en ${rawFieldName}`;
  }

  return `${action} en ${entry.entityType}`;
}

export function WikiTemplateList({
  entry,
  onLongPress,
  delayLongPress,
}: {
  entry: WikiRecentTemplateEntry;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
}) {
  const palette = useThemePalette();
  const { width } = useWindowDimensions();
  const density = getFeatureDensity(width);
  const scale = getFeatureScale(width);

  const isXs = density === 'xs';
  const isSm = density === 'sm';
  const mediaSize = Math.round((isXs ? 74 : isSm ? 82 : 90) * scale);
  const titleSize = Math.round((isXs ? 13 : 14) * scale);
  const titleLineHeight = Math.round(titleSize * 1.22);
  const titleBlockMinHeight = titleLineHeight * 2;
  const metaSize = Math.round((isXs ? 10 : 11) * scale);

  const { title, dependency } = resolveTitleAndDependency(entry);
  const auditSummary = resolveAuditSummary(entry);
  const imageUrl = safeText(entry.imageUrl) === '—' ? '' : safeText(entry.imageUrl);

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      style={[
        styles.container,
        {
          borderColor: withAlpha(palette.uiListBorder, 0.9),
          backgroundColor: withAlpha(palette.uiListBg, 0.9),
          shadowColor: palette.collectorShadow,
          marginHorizontal: 0,
          paddingRight: 0,
        },
      ]}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.1), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <View style={[styles.row, { gap: Math.round(10 * scale), minHeight: mediaSize }]}> 
        <View style={[styles.media, { width: mediaSize }]}> 
          {imageUrl ? (
            <Image source={{ uri: imageUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={[styles.imageFallback, { backgroundColor: withAlpha(palette.uiListHover, 0.45) }]}>
              <ThemedText style={[styles.imageFallbackText, { color: palette.textSecondary }]}>IMG</ThemedText>
            </View>
          )}
        </View>

        <View
          style={[
            styles.content,
            {
              paddingVertical: 0,
              paddingLeft: Math.round((isXs ? 10 : 12) * scale),
              paddingRight: Math.round((isXs ? 8 : 10) * scale),
            },
          ]}
        >
          <ThemedText
            style={[
              styles.title,
              {
                color: palette.collectorTextHeading,
                fontFamily: Fonts.serifSemiBold || Fonts.serif,
                fontSize: titleSize,
                lineHeight: titleLineHeight,
              },
            ]}
            numberOfLines={2}
            ellipsizeMode="tail"
          >
            {title}
          </ThemedText>

          <ThemedText
            style={[styles.dependency, { color: palette.collectorAccent, fontSize: Math.round((isXs ? 11 : 12) * scale) }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {dependency}
          </ThemedText>

          <ThemedText style={[styles.meta, { color: palette.collectorTextMeta, fontSize: metaSize }]} numberOfLines={1} ellipsizeMode="tail">
            {auditSummary}
          </ThemedText>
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
  row: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  media: {
    borderRadius: 0,
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
    alignSelf: 'stretch',
  },
  image: {
    ...StyleSheet.absoluteFillObject,
  },
  imageFallback: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  imageFallbackText: {
    fontSize: 11,
    fontWeight: '700',
  },
  content: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 1,
  },
  title: {
    fontSize: 14,
    fontWeight: '600',
  },
  dependency: {
    fontSize: 12,
    fontWeight: '400',
  },
  meta: {
    fontSize: 11,
    fontWeight: '500',
  },
});
