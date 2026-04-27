import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { GovernanceAuditFeedEntry } from '@collexionis/lib';
import { ThemedText } from '@/components/ui/themed-text';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { GestureResponderEvent, Image, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';

function safeText(value: unknown): string {
  const text = String(value ?? '').trim();
  return text || '—';
}

function humanizeFieldName(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'el campo';
  const normalized = raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return normalized || 'el campo';
}

function resolveEntityLabel(entry: GovernanceAuditFeedEntry): string {
  const entityType = String(entry.suggestion?.entityType || '').toUpperCase();
  if (entityType === 'COLLECTION') return 'la coleccion';
  if (entityType === 'ITEM') return 'el item';
  if (entityType === 'ITEM_VERSION') return 'la version del item';

  const source = `${safeText(entry.suggestion?.entityLabel)} ${safeText(entry.suggestion?.entityName)} ${safeText(entry.suggestion?.entityId)}`.toLowerCase();
  if (source.includes('collection') || source.includes('coleccion')) return 'la coleccion';
  if (source.includes('version')) return 'la version del item';
  if (source.includes('item')) return 'el item';
  return 'la coleccion';
}

function resolveEntityOwnerPhrase(entityLabel: string): string {
  if (entityLabel === 'el item') return 'del item';
  if (entityLabel === 'la coleccion') return 'de la coleccion';
  if (entityLabel === 'la version del item') return 'de la version del item';
  return 'de la coleccion';
}

function normalizeTitleWithThreeDigits(rawTitle: string): string {
  const title = rawTitle.trim();
  if (!title) return title;

  const withSeparator = title.match(/^(\d{1,2})(\s*[-:|]\s*)(.+)$/);
  if (withSeparator) {
    return `${withSeparator[1].padStart(3, '0')}${withSeparator[2]}${withSeparator[3]}`;
  }

  const spaceSeparated = title.match(/^(\d{1,2})(\s+)(.+)$/);
  if (spaceSeparated) {
    return `${spaceSeparated[1].padStart(3, '0')}${spaceSeparated[2]}${spaceSeparated[3]}`;
  }

  return title;
}

function describeWikiActivity(entry: GovernanceAuditFeedEntry): string {
  const oldValue = String(entry.suggestion?.oldValue ?? '').trim();
  const newValue = String(entry.suggestion?.newValue ?? '').trim();
  const oldValueLc = oldValue.toLowerCase();
  const newValueLc = newValue.toLowerCase();
  const entity = resolveEntityLabel(entry);
  const fieldName = humanizeFieldName(entry.suggestion?.fieldName);
  const owner = resolveEntityOwnerPhrase(entity);
  const eventType = String(entry.eventType || entry.action || '').toUpperCase();

  // "none -> valor" is considered an update; creation is only when previous value truly did not exist.
  const hadNoPreviousValue = oldValueLc === '' || oldValueLc === 'null' || oldValueLc === 'undefined';
  const hasMeaningfulNewValue = newValueLc !== '' && newValueLc !== 'null' && newValueLc !== 'undefined' && newValueLc !== 'none';
  const isCreation = hadNoPreviousValue && hasMeaningfulNewValue;
  const isDeletion = (newValueLc === '' || newValueLc === 'none' || newValueLc === 'null') && oldValueLc !== '' && oldValueLc !== 'none' && oldValueLc !== 'null';

  if (eventType.includes('APPROVE') || eventType === 'CHANGE_APPLIED' || eventType === 'SUGGESTION_CLOSED') {
    if (isCreation) {
      return `Se aprobo una creacion en ${fieldName} ${owner}.`;
    }
    if (isDeletion) {
      return `Se aprobo una eliminacion en ${fieldName} ${owner}.`;
    }
    return `Se aprobo una actualizacion en ${fieldName} ${owner}.`;
  }
  if (eventType.includes('REJECT')) {
    if (isCreation) {
      return `Se rechazo una creacion en ${fieldName} ${owner}.`;
    }
    if (isDeletion) {
      return `Se rechazo una eliminacion en ${fieldName} ${owner}.`;
    }
    return `Se rechazo una actualizacion en ${fieldName} ${owner}.`;
  }
  if (eventType.includes('EXPIRE') || eventType.includes('CANCEL')) {
    return `El proceso se cerro sin aprobacion en ${fieldName} ${owner}.`;
  }

  if (isCreation) {
    return `Se registro una creacion en ${fieldName} ${owner}.`;
  }
  if (isDeletion) {
    return `Se registro una eliminacion en ${fieldName} ${owner}.`;
  }
  return `Se registro una actualizacion en ${fieldName} ${owner}.`;
}

function formatAuditDate(entry: GovernanceAuditFeedEntry): string {
  const rawDate = entry.timestamp || (entry as any).closedAt || (entry as any).createdAt || (entry as any).updatedAt;
  if (!rawDate) return 'sin fecha';
  const date = new Date(String(rawDate));
  if (Number.isNaN(date.getTime())) return 'sin fecha';
  return date.toLocaleString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function WikiActivityList({
  entry,
  onLongPress,
  delayLongPress,
}: {
  entry: GovernanceAuditFeedEntry;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
}) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const density = getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, density);

  const mediaWidth = metrics.mediaWidth;
  const titleSize = metrics.titleSize;
  const titleLineHeight = metrics.titleLineHeight;
  const titleBlockMinHeight = metrics.titleBlockMinHeight;
  const metaSize = metrics.metaSize;

  const mediaUrl = String(entry.suggestion?.entityImageUrl || '').trim();
  const title = normalizeTitleWithThreeDigits(safeText(entry.suggestion?.entityName || entry.suggestion?.entityId));
  const activitySummary = describeWikiActivity(entry);
  const activityDate = formatAuditDate(entry);

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      style={[
        styles.container,
        {
          borderColor: withAlpha(palette.uiListBorder, 0.9),
          backgroundColor: withAlpha(palette.uiListBg, 0.88),
          shadowColor: palette.collectorShadow,
          paddingLeft: 0,
          paddingRight: metrics.containerPadRight,
          marginHorizontal: metrics.horizontalMargin,
        },
      ]}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.1), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <View style={[styles.contentRow, { gap: metrics.rowGap, minHeight: mediaWidth }]}>
        <View style={[styles.mediaColumn, { width: mediaWidth }]}>
          {mediaUrl ? (
            <Image source={{ uri: mediaUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={[styles.imageFallback, { backgroundColor: withAlpha(palette.uiListHover, 0.4) }]}>
              <ThemedText style={[styles.imageFallbackText, { color: palette.textSecondary }]}>IMG</ThemedText>
            </View>
          )}
          <View style={[styles.mediaOverlay, { backgroundColor: withAlpha(palette.obsidianBlack, 0.16) }]} />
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
          <View style={styles.topRow}>
            <View style={{ flex: 1, minHeight: titleBlockMinHeight, justifyContent: 'center' }}>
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
                ellipsizeMode="tail"
              >
                {title}
              </Text>
            </View>
          </View>

          <ThemedText
            style={[
              styles.nickname,
              {
                color: palette.collectorAccent,
                fontSize: Math.round((metrics.isXs ? 11 : 12) * metrics.scale),
              },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {activitySummary}
          </ThemedText>

          <ThemedText
            style={[styles.meta, { color: palette.collectorTextMeta, fontSize: Math.max(10, Math.round(metaSize * 0.94)), textAlign: 'right' }]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {activityDate}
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
  contentRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
  },
  mediaColumn: {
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
    fontSize: 12,
    fontWeight: '600',
  },
  mediaOverlay: {
    ...StyleSheet.absoluteFillObject,
  },
  infoColumn: {
    flex: 1,
    justifyContent: 'space-between',
    gap: 1,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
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
    fontWeight: '500',
  },
});
