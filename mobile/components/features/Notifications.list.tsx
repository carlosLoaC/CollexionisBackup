import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { withAlpha } from '@/constants/globals';
import { GovernanceNotification } from '@collexionis/lib';
import { MaterialIcons } from '@expo/vector-icons';
import { ThemedText } from '@/components/ui/themed-text';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Pressable, StyleSheet, View, useWindowDimensions } from 'react-native';

function splitNotificationLines(entry: GovernanceNotification) {
  const rawTitle = String(entry.title || 'Notificación').trim();
  const rawBody = String(entry.body || '').trim();
  const customSplitToken = '||';
  const separatorIndex = rawTitle.indexOf(':');

  // Explicit 2-line body split: "line2 || line3"
  // Used by trading notifications to keep a stable visual pattern.
  if (rawBody.includes(customSplitToken)) {
    const [left, right] = rawBody.split(customSplitToken).map((part) => part.trim());
    return {
      headline: rawTitle || 'Notificación',
      nameLine: left || ' ',
      detailLine: right || '',
    };
  }

  if (separatorIndex >= 0) {
    const headline = rawTitle.slice(0, separatorIndex).trim() || 'Notificación';
    const nameLine = rawTitle.slice(separatorIndex + 1).trim() || rawBody || ' ';
    const detailLine = rawBody && rawBody !== nameLine ? rawBody : '';
    return { headline, nameLine, detailLine };
  }

  return {
    headline: rawTitle || 'Notificación',
    nameLine: rawBody || ' ',
    detailLine: '',
  };
}

function humanizeNotificationType(type: string): string {
  const normalized = String(type || '').trim();
  if (!normalized) return 'Actualización de estado';
  const spaced = normalized.toLowerCase().replace(/_/g, ' ').trim();
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function isEscalationNotification(type: string): boolean {
  const upper = String(type || '').toUpperCase();
  return upper.includes('ESCALATED') || upper.includes('EXPERT') || upper.includes('SYSTEM');
}

function stripEscalationStatusSuffix(value: string): string {
  const normalized = String(value || '').replace(/\s+/g, ' ').trim();
  if (!normalized) return '';

  // Remove known trailing status tails emitted by legacy lifecycle copies.
  const legacyTail = normalized.match(
    /^(.*?)(?:\s[-–—]\s*(?:suggestion\s+escal(?:ed|ated)\s+(?:expert|system)|pending(?:[_\s-]?(?:expert|system|community))?|approved|rejected|closed))$/i,
  );
  if (legacyTail && legacyTail[1]) return legacyTail[1].trim();

  // Fallback: remove a simple final dash-segment only when it looks like a status token.
  const genericTail = normalized.match(/^(.*?)(?:\s[-–—]\s([a-z_\s-]{3,40}))$/i);
  if (genericTail && genericTail[1] && genericTail[2]) {
    const token = genericTail[2].trim().toLowerCase();
    if (
      token.includes('pending')
      || token.includes('expert')
      || token.includes('system')
      || token.includes('community')
      || token.includes('approved')
      || token.includes('rejected')
      || token.includes('closed')
      || token.includes('escal')
    ) {
      return genericTail[1].trim();
    }
  }

  return normalized;
}

function buildEscalationInfoLine(entry: GovernanceNotification, contextLine: string, nameLine: string, detailLine: string): string {
  const body = stripEscalationStatusSuffix(String(entry.body || '').replace(/\s+/g, ' ').trim());
  if (body) return body;

  const context = stripEscalationStatusSuffix(String(contextLine || '').trim());
  if (context) return context;

  const name = stripEscalationStatusSuffix(String(nameLine || '').trim());
  if (name) return name;

  const detail = stripEscalationStatusSuffix(String(detailLine || '').trim());
  if (detail) return detail;

  return humanizeNotificationType(entry.type);
}

function buildContextLine(entry: GovernanceNotification, nameLine: string): string {
  const type = String(entry.type || '').toUpperCase();
  const body = String(entry.body || '').trim();
  if (!type.includes('SUGGESTION') && !type.includes('VOTE')) return '';
  if (!body.includes('·')) return '';

  const parts = body.split('·').map((part) => part.trim()).filter(Boolean);
  const entityLabel = parts[0] || '';
  if (!entityLabel) return '';

  const normalizedName = String(nameLine || '').trim();
  if (!normalizedName) return entityLabel;
  return `${normalizedName}`;
}

function formatDate(value?: string) {
  if (!value) return 'sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'sin fecha';
  return date.toLocaleString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function getNotificationIcon(type: string): { icon: keyof typeof MaterialIcons.glyphMap; color: string } {
  const upperType = String(type || '').toUpperCase();

  if (upperType.includes('SUGGESTION_MOVED')) return { icon: 'edit-note', color: '#FFD700' };
  if (upperType.includes('VOTE')) return { icon: 'how-to-vote', color: '#FFD700' };
  if (upperType.includes('APPROVED')) return { icon: 'check-circle', color: '#4CAF50' };
  if (upperType.includes('REJECTED')) return { icon: 'cancel', color: '#F44336' };
  if (upperType.includes('CLOSED')) return { icon: 'lock', color: '#FF9800' };
  if (upperType.includes('RECEIVED')) return { icon: 'mail', color: '#FFD700' };
  if (upperType.includes('OFFER')) return { icon: 'local-offer', color: '#FFD700' };
  return { icon: 'notifications', color: '#999999' };
}

export function NotificationsList({
  entry,
  busy = false,
  onPress,
}: {
  entry: GovernanceNotification;
  busy?: boolean;
  onPress?: (entry: GovernanceNotification) => void;
}) {
  const palette = useThemePalette();
  const { width } = useWindowDimensions();
  const density = getFeatureDensity(width);
  const metrics = getFeatureListMetrics(width, density);
  const scale = Math.max(0.88, Math.min(1.26, metrics.scale));
  const unread = entry.status === 'UNREAD';
  const { icon, color } = getNotificationIcon(entry.type);
  const { headline, nameLine, detailLine } = splitNotificationLines(entry);
  const contextLine = buildContextLine(entry, nameLine);
  const useEscalationLayout = isEscalationNotification(entry.type);
  const escalationDisplayInfo = buildEscalationInfoLine(entry, contextLine, nameLine, detailLine);

  return (
    <Pressable
      disabled={busy}
      onPress={() => onPress?.(entry)}
      style={({ pressed }) => [
        styles.container,
        {
          borderColor: unread ? palette.collectorAccent : withAlpha(palette.uiListBorder, 0.9),
          backgroundColor: withAlpha(palette.uiListBg, unread ? 0.92 : 0.88),
          shadowColor: palette.collectorShadow,
          paddingHorizontal: Math.max(10, Math.round(metrics.infoPadLeft)),
          paddingVertical: Math.round(12 * scale),
          minHeight: Math.round(metrics.mediaWidth + 6),
          opacity: pressed || busy ? 0.84 : 1,
        },
      ]}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
      />
      <View style={[styles.row, { gap: Math.max(10, metrics.rowGap) }]}>
        <View style={[styles.iconWrap, { width: Math.round(40 * scale), height: Math.round(40 * scale) }]}>
          <MaterialIcons name={icon as any} size={Math.round(30 * scale)} color={color} />
        </View>

        <View style={styles.content}>
          <View style={[styles.titleBlock, { minHeight: Math.round(34 * scale) }]}>
            <ThemedText style={[styles.title, { color: palette.collectorTextHeading, fontSize: metrics.titleSize, lineHeight: metrics.titleLineHeight }]} numberOfLines={1}>
              {headline}
            </ThemedText>
            <ThemedText
              style={[styles.nameLine, { color: palette.collectorTextMeta, fontSize: metrics.tagSize, lineHeight: Math.round(metrics.tagSize * 1.2) }]}
              numberOfLines={useEscalationLayout ? 2 : 1}
            >
              {useEscalationLayout ? escalationDisplayInfo : (contextLine || nameLine)}
            </ThemedText>
          </View>

          {!useEscalationLayout ? (
            <ThemedText style={[styles.detailLine, { color: palette.collectorTextMeta, fontSize: metrics.metaSize, lineHeight: Math.round(metrics.metaSize * 1.2) }]} numberOfLines={1}>
              {detailLine || '\u00A0'}
            </ThemedText>
          ) : null}

          <View style={styles.footer}>
            {unread && (
              <View
                style={[
                  styles.unreadDot,
                  { backgroundColor: palette.collectorAccent, width: Math.max(8, Math.round(8 * scale)), height: Math.max(8, Math.round(8 * scale)), borderRadius: Math.max(4, Math.round(4 * scale)) },
                ]}
              />
            )}
            <ThemedText style={[styles.meta, { color: palette.collectorTextMeta, fontSize: metrics.metaSize, marginLeft: 'auto' }]}>
              {formatDate(entry.createdAt)}
            </ThemedText>
          </View>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 12,
    minHeight: 96,
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 4,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  content: {
    flex: 1,
    gap: 6,
  },
  titleBlock: {
    justifyContent: 'center',
    gap: 2,
  },
  title: {
    fontSize: 14,
    fontWeight: '700',
  },
  nameLine: {
    fontSize: 12,
    fontWeight: '400',
  },
  detailLine: {
    fontSize: 11,
    fontWeight: '400',
  },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    justifyContent: 'space-between',
  },
  meta: {
    fontSize: 11,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
});
