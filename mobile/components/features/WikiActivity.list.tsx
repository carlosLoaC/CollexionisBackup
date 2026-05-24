import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandImage } from '@/components/ui/BrandImage';
import { Fonts, withAlpha } from '@/constants/globals';
import { GovernanceAuditFeedEntry } from '@collexionis/lib';
import { ThemedText } from '@/components/ui/themed-text';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { GestureResponderEvent, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';

function safeText(value: unknown): string {
  const text = String(value ?? '').trim();
  return text || '—';
}

function humanizeFieldName(value: unknown): string {
  const raw = String(value ?? '').trim();
  if (!raw) return 'campo';
  const normalized = raw
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_.-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
  return normalized || 'campo';
}

function resolveEntityKind(entry: GovernanceAuditFeedEntry): string {
  const entityType = String(entry.Suggestion?.EntityType || '').toUpperCase();
  if (entityType === 'COLLECTION') return 'Colección';
  if (entityType === 'ITEM') return 'Item';
  if (entityType === 'ITEM_VERSION') return 'Versión';
  if (entityType === 'PUBLISHER') return 'Editorial';
  if (entityType === 'COLLECTION_TAG') return 'Tag';
  return entityType ? entityType.charAt(0) + entityType.slice(1).toLowerCase() : 'Entidad';
}

function resolveEventDescriptor(entry: GovernanceAuditFeedEntry): { label: string; tone: 'positive' | 'negative' | 'neutral' } {
  const eventType = String(entry.EventType || entry.Action || '').toUpperCase();
  if (eventType.includes('APPROVE') || eventType === 'CHANGE_APPLIED' || eventType === 'SUGGESTION_CLOSED') {
    return { label: 'Aprobado', tone: 'positive' };
  }
  if (eventType.includes('REJECT')) {
    return { label: 'Rechazado', tone: 'negative' };
  }
  if (eventType.includes('EXPIRE') || eventType.includes('CANCEL')) {
    return { label: 'Cerrado', tone: 'neutral' };
  }
  if (eventType.includes('CREATE')) {
    return { label: 'Creado', tone: 'positive' };
  }
  if (eventType.includes('UPDATE')) {
    return { label: 'Actualizado', tone: 'neutral' };
  }
  return { label: 'Registrado', tone: 'neutral' };
}

function summarizeValue(raw: string | null | undefined, max = 28): string {
  const v = String(raw ?? '').trim();
  if (!v || v.toLowerCase() === 'null' || v.toLowerCase() === 'undefined' || v.toLowerCase() === 'none') return '∅';
  if (v.length > max) return `${v.slice(0, max - 1)}…`;
  return v;
}

function buildChangeLine(entry: GovernanceAuditFeedEntry): string {
  const oldVal = summarizeValue(entry.Suggestion?.OldValue);
  const newVal = summarizeValue(entry.Suggestion?.NewValue);
  const field = humanizeFieldName(entry.Suggestion?.FieldName);

  if (oldVal === '∅' && newVal !== '∅') return `${field} +${newVal}`;
  if (newVal === '∅' && oldVal !== '∅') return `${field} −${oldVal}`;
  if (oldVal === '∅' && newVal === '∅') return field;
  return `${field}  ${oldVal} → ${newVal}`;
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

function formatAuditDate(entry: GovernanceAuditFeedEntry): string {
  const rawDate = entry.Timestamp || (entry as any).ClosedAt || (entry as any).CreatedAt || (entry as any).UpdatedAt;
  if (!rawDate) return '—';
  const date = new Date(String(rawDate));
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('es-ES', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function resolveWikiEntityType(entry: GovernanceAuditFeedEntry):
  | 'collection'
  | 'item'
  | 'itemVersion'
  | 'collectionTag'
  | 'collectionType'
  | 'publisher'
  | null {
  const t = String(entry.Suggestion?.EntityType || '').toUpperCase();
  if (t === 'COLLECTION') return 'collection';
  if (t === 'ITEM') return 'item';
  if (t === 'ITEM_VERSION') return 'itemVersion';
  if (t === 'COLLECTION_TAG') return 'collectionTag';
  if (t === 'COLLECTION_TYPE') return 'collectionType';
  if (t === 'PUBLISHER') return 'publisher';
  return null;
}

export function WikiActivityList({
  entry,
  onPress,
  onLongPress,
  delayLongPress,
}: {
  entry: GovernanceAuditFeedEntry;
  onPress?: (focus: { type: 'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'collectionType' | 'publisher'; id: string }) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
}) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const density = getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, density);

  // Use the exact same dimensional contract as Item.list. The wiki row
  // hosts a different information set, but the spatial template (media
  // square, gap, info column, padding) MUST match so all lists feel
  // unified across the app.
  const mediaSize = metrics.mediaWidth;
  const titleSize = metrics.titleSize;
  const titleLineHeight = metrics.titleLineHeight;
  const tagSize = metrics.tagSize;
  const metaSize = metrics.metaSize;

  const mediaUrl = String(entry.Suggestion?.EntityImageUrl || '').trim();
  const title = normalizeTitleWithThreeDigits(safeText(entry.Suggestion?.EntityName || entry.Suggestion?.EntityId));
  const entityKind = resolveEntityKind(entry);
  const changeLine = buildChangeLine(entry);
  const activityDate = formatAuditDate(entry);

  const wikiType = resolveWikiEntityType(entry);
  const targetEntityId = String(entry.Suggestion?.EntityId || '').trim();
  const canNavigate = Boolean(onPress && wikiType && targetEntityId);

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={canNavigate ? () => {
        console.log('[wiki-feed] openEntity', { type: wikiType, id: targetEntityId, entityType: entry.Suggestion?.EntityType });
        onPress!({ type: wikiType!, id: targetEntityId });
      } : undefined}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
      style={[
        styles.container,
        {
          borderColor: withAlpha(palette.uiListBorder, 0.85),
          backgroundColor: withAlpha(palette.uiListBg, 0.9),
          shadowColor: palette.collectorShadow,
          paddingLeft: 0,
          paddingRight: metrics.containerPadRight,
        },
      ]}
    >
      {/* Decorative gradient must NOT intercept touches — otherwise the
          row appears non-tappable on some Android builds. */}
      <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>
        <LinearGradient
          colors={[withAlpha(palette.uiCardGlow, 0.08), 'transparent']}
          start={{ x: 0.15, y: 0 }}
          end={{ x: 0.85, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
      </View>

      {/* contentRow mirrors Item.list exactly (gap, alignment, minHeight). */}
      <View style={[styles.contentRow, { gap: metrics.rowGap, minHeight: mediaSize }]}>
        <View
          style={[
            styles.mediaColumn,
            {
              width: mediaSize,
              height: mediaSize,
            },
          ]}
        >
          <BrandImage uri={mediaUrl} variant="thumbnail" style={StyleSheet.absoluteFillObject} />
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
          {/* Header: TYPE label (left) · DATE (right). The "Aprobado"
              status was removed — every entry in this feed is already
              approved + applied, so showing it on every row is noise.
              Surfacing the date here frees the bottom line for the
              actual change diff. */}
          <View style={styles.headerRow}>
            <ThemedText
              style={[
                styles.kindLabel,
                { color: palette.collectorAccent, fontSize: tagSize },
              ]}
              numberOfLines={1}
            >
              {String(entityKind || '').toUpperCase()}
            </ThemedText>
            <ThemedText
              style={[
                styles.headerDate,
                { color: palette.collectorTextMeta, fontSize: tagSize },
              ]}
              numberOfLines={1}
            >
              {activityDate}
            </ThemedText>
          </View>

          {/* Title: same minHeight + centering as Item.list title block. */}
          <View style={{ minHeight: metrics.titleBlockMinHeight, justifyContent: 'center' }}>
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
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {title}
            </Text>
          </View>

          {/* Bottom: change diff (full width, single line). */}
          <ThemedText
            style={[
              styles.changeLine,
              { color: palette.textSecondary, fontSize: metaSize },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {changeLine}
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
    alignItems: 'center',
  },
  mediaColumn: {
    alignSelf: 'center',
    position: 'relative',
    overflow: 'hidden',
  },
  infoColumn: {
    flex: 1,
    gap: 3,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kindLabel: {
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    flexShrink: 1,
  },
  headerDate: {
    fontWeight: '500',
    flexShrink: 0,
  },
  name: {
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  changeLine: {
    fontWeight: '500',
    letterSpacing: 0.1,
    fontVariant: ['tabular-nums'],
  },
});
