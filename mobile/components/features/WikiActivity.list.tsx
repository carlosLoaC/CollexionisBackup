import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { CachedImage } from '@/components/ui/CachedImage';
import { Fonts, withAlpha } from '@/constants/globals';
import { GovernanceAuditFeedEntry } from '@collexionis/lib';
import { ThemedText } from '@/components/ui/themed-text';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { GestureResponderEvent, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from 'react-native';

// Same gray palette used by Item.list when an entity has no usable image.
// Wiki rows reuse it so the visual contract is identical: a flat gray
// square + "IMG" label, never a brand mark inside a list cell.
const ITEM_LIST_GRAY = {
  imageBg: '#888888',
  imageBorder: '#626262',
  secondary: '#E0E0E0',
};

// Reject SVG/brand-asset URLs the same way BrandImage does — a list row
// must never render the wordmark or brand mark cropped square.
const BRAND_ASSET_HINT = /(wordmark|collexionis-logo|brand-banner|logo-cx|cx-logo|logotype)/i;
const SVG_URI = /\.svg(\?.*)?$/i;
function isUsableMediaUrl(uri: string): boolean {
  if (!uri) return false;
  if (SVG_URI.test(uri)) return false;
  if (BRAND_ASSET_HINT.test(uri)) return false;
  return true;
}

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

  // Canonical Item.list contract: square media of `metrics.mediaWidth`,
  // flush to the rounded container corner. No custom mini-thumbnails.
  const mediaSize = metrics.mediaWidth;

  const titleSize = Math.max(13, Math.round(metrics.titleSize * 0.96));
  const titleLineHeight = Math.round(titleSize * 1.2);
  const tagSize = Math.max(10, Math.round(metrics.tagSize * 0.88));
  const metaSize = Math.max(10, Math.round(metrics.metaSize * 0.96));

  const rawMediaUrl = String(entry.Suggestion?.EntityImageUrl || '').trim();
  const mediaUrl = isUsableMediaUrl(rawMediaUrl) ? rawMediaUrl : '';
  const title = normalizeTitleWithThreeDigits(safeText(entry.Suggestion?.EntityName || entry.Suggestion?.EntityId));
  const entityKind = resolveEntityKind(entry);
  const event = resolveEventDescriptor(entry);
  const changeLine = buildChangeLine(entry);
  const activityDate = formatAuditDate(entry);

  const eventColor =
    event.tone === 'positive' ? palette.collectorSuccess
      : event.tone === 'negative' ? palette.destructive
      : palette.collectorAccent;

  const wikiType = resolveWikiEntityType(entry);
  const targetEntityId = String(entry.Suggestion?.EntityId || '').trim();
  const canNavigate = Boolean(onPress && wikiType && targetEntityId);

  return (
    <TouchableOpacity
      activeOpacity={0.88}
      onPress={canNavigate ? () => onPress!({ type: wikiType!, id: targetEntityId }) : undefined}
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
          marginHorizontal: metrics.horizontalMargin,
        },
      ]}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.08), 'transparent']}
        start={{ x: 0.15, y: 0 }}
        end={{ x: 0.85, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />

      <View style={[styles.contentRow, { gap: metrics.rowGap, minHeight: mediaSize }]}>
        {/* Square media — replicates Item.list exactly: flush to the
            rounded container corner, no inner border, gray "IMG" fallback
            when the entity has no usable image. Brand marks are reserved
            for hero/card surfaces, never list rows. */}
        <View
          style={[
            styles.mediaColumn,
            {
              width: mediaSize,
              height: mediaSize,
            },
          ]}
        >
          {mediaUrl ? (
            <CachedImage source={{ uri: mediaUrl }} style={styles.image} resizeMode="cover" />
          ) : (
            <View style={[styles.imageFallback, { backgroundColor: ITEM_LIST_GRAY.imageBg }]}>
              <Text style={[styles.imageFallbackText, { color: ITEM_LIST_GRAY.secondary }]}>IMG</Text>
            </View>
          )}
        </View>

        <View
          style={[
            styles.infoColumn,
            {
              minHeight: mediaSize,
              paddingLeft: metrics.infoPadLeft,
              paddingRight: metrics.infoPadRight,
            },
          ]}
        >
          <View style={styles.headerRow}>
            <View
              style={[
                styles.kindChip,
                {
                  borderColor: withAlpha(palette.collectorAccent, 0.55),
                  backgroundColor: withAlpha(palette.collectorAccent, 0.09),
                },
              ]}
            >
              <ThemedText
                style={[styles.kindChipText, { color: palette.collectorAccent, fontSize: tagSize }]}
                numberOfLines={1}
              >
                {entityKind}
              </ThemedText>
            </View>
            <View style={styles.eventChip}>
              <View style={[styles.eventDot, { backgroundColor: eventColor }]} />
              <ThemedText
                style={[styles.eventLabel, { color: eventColor, fontSize: tagSize }]}
                numberOfLines={1}
              >
                {event.label}
              </ThemedText>
            </View>
          </View>

          {/* Title (single line for compactness) */}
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

          {/* Bottom: change diff (left, flex) · date (right) */}
          <View style={styles.footerRow}>
            <ThemedText
              style={[
                styles.changeLine,
                { color: palette.textSecondary, fontSize: Math.max(11, metaSize) },
              ]}
              numberOfLines={1}
              ellipsizeMode="tail"
            >
              {changeLine}
            </ThemedText>
            <ThemedText
              style={[
                styles.meta,
                { color: palette.collectorTextMeta, fontSize: metaSize },
              ]}
              numberOfLines={1}
            >
              {activityDate}
            </ThemedText>
          </View>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderRadius: 14,
    borderWidth: 1,
    marginVertical: 5,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 14,
    elevation: 4,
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
    justifyContent: 'space-between',
    gap: 6,
    paddingVertical: 8,
    paddingRight: 12,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  kindChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 2,
    flexShrink: 0,
  },
  kindChipText: {
    fontWeight: '700',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
  },
  eventChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 0,
  },
  eventDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  eventLabel: {
    fontWeight: '700',
    letterSpacing: 0.3,
  },
  name: {
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  changeLine: {
    flex: 1,
    fontWeight: '500',
    letterSpacing: 0.1,
    fontVariant: ['tabular-nums'],
  },
  meta: {
    fontWeight: '500',
    flexShrink: 0,
  },
});
