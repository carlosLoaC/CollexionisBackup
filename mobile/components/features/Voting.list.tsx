import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import { GovernanceVotingFeedSuggestion } from '@collexionis/lib';
import Ionicons from '@expo/vector-icons/Ionicons';
import { ThemedText } from '@/components/ui/themed-text';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useRef } from 'react';
import { Animated, GestureResponderEvent, Image, Pressable, StyleSheet, TouchableOpacity, View, useWindowDimensions } from 'react-native';

function humanizeFieldName(fieldName: string) {
  const normalized = String(fieldName || '').trim();
  const special: Record<string, string> = {
    url: 'URL',
    imageUrl: 'URL de imagen',
    logoUrl: 'URL de logo',
    websiteUrl: 'URL web',
    officialUrl: 'URL oficial',
    iconUrl: 'URL de icono',
    thumbnailUrl: 'URL de miniatura',
    versionCode: 'Código de versión',
    versionName: 'Nombre de versión',
    colorVariant: 'Variante de color',
    releaseDate: 'Fecha de lanzamiento',
    discontinuedDate: 'Fecha de descatalogación',
    countryCode: 'País',
    legalName: 'Nombre legal',
    publicName: 'Nombre público',
    collectionTypeId: 'Tipo de colección',
    collectionTagId: 'Tag',
    publisherId: 'Publisher',
    itemId: 'Item',
    collectionId: 'Colección',
  };

  if (special[normalized]) return special[normalized];

  const spaced = normalized
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();

  if (!spaced) return 'Entrada';

  return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
}

function normalizeValue(value?: string) {
  const trimmed = String(value ?? '').trim();
  return trimmed || 'Sin valor';
}

function extractCatalogImagesFromPayload(entry: GovernanceVotingFeedSuggestion): Array<{
  url?: string;
  thumbnailUrl?: string;
  isPrimary?: boolean;
}> {
  if (entry.FieldName !== 'catalogImages') return [];
  const payload = entry.Payload as { catalogImages?: unknown } | undefined;
  if (!payload || !Array.isArray(payload.catalogImages)) return [];

  return payload.catalogImages
    .map((img) => (img && typeof img === 'object' ? (img as any) : null))
    .filter((img): img is { url?: string; thumbnailUrl?: string; isPrimary?: boolean } => !!img);
}

function buildChangeSummary(entry: GovernanceVotingFeedSuggestion): string {
  const oldValue = normalizeValue(entry.OldValue);
  const newValue = normalizeValue(entry.NewValue);
  return `${oldValue}  →  ${newValue}`;
}

function normalizeItemNumberPrefix(value: string): string {
  return value.replace(/^(\d{1,3})(\s*[-.:#]\s*)/, (_, rawNum: string, separator: string) => {
    return `${rawNum.padStart(3, '0')}${separator}`;
  });
}

function normalizeEntityDisplay(entry: GovernanceVotingFeedSuggestion): string {
  const rawEntityName = String(entry.EntityName || entry.EntityId || '').trim();
  const entityName =
    entry.EntityType === 'ITEM' && rawEntityName
      ? normalizeItemNumberPrefix(rawEntityName)
      : rawEntityName;

  if (entityName) return entityName;

  const fallback = `${entry.EntityLabel || 'Entidad'} ${entry.EntityId || ''}`.trim();
  return entry.EntityType === 'ITEM' ? normalizeItemNumberPrefix(fallback) : fallback;
}

function formatDateTime(value?: string) {
  if (!value) return 'sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'sin fecha';
  return date.toLocaleString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function VotingList({
  entry,
  busy = false,
  onApprove,
  onReject,
  onLongPress,
  delayLongPress,
}: {
  entry: GovernanceVotingFeedSuggestion;
  busy?: boolean;
  onApprove?: (id: string) => void;
  onReject?: (id: string) => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
}) {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const density = getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, density);
  const isXs = metrics.isXs;
  const isSm = metrics.isSm;
  const scale = metrics.scale;
  const stageLabel =
    entry.ReviewStage === 'PUBLISHER_REVIEW'
      ? 'Publisher'
      : entry.ReviewStage === 'SYSTEM_REVIEW'
        ? 'Sistema'
        : entry.ReviewStage === 'EXPERT_REVIEW'
          ? 'Experto'
          : 'Comunidad';
  const fieldLabel = humanizeFieldName(entry.FieldName);
  const changeSummary = buildChangeSummary(entry);
  const suggestionLine = `Se sugirio cambiar ${fieldLabel}`;
  const shouldShowCreator = entry.IsCreator;
  const shouldShowVoteActions = !entry.IsCreator && entry.CanVote && onApprove && onReject;
  const shouldShowVoted = !entry.IsCreator && !entry.CanVote;
  const entityDisplay = normalizeEntityDisplay(entry);
  const payloadImages = extractCatalogImagesFromPayload(entry);
  const payloadPrimaryImage = payloadImages.find((img) => img.isPrimary)?.thumbnailUrl
    || payloadImages.find((img) => img.isPrimary)?.url
    || payloadImages[0]?.thumbnailUrl
    || payloadImages[0]?.url
    || '';
  const mediaUrl = String(entry.EntityImageUrl || payloadPrimaryImage || '').trim();
  const mediaWidth = metrics.mediaWidth;
  const rightBlockWidth = Math.round((isXs ? 64 : isSm ? 72 : 78) * scale);
  const titleSize = metrics.titleSize;
  const titleLineHeight = metrics.titleLineHeight;
  const titleBlockMinHeight = metrics.titleBlockMinHeight;
  const tagSize = metrics.tagSize;
  const metaSize = metrics.metaSize;
  const rightDateSize = Math.round((isXs ? 8 : 9) * scale);
  const horizontalMargin = metrics.horizontalMargin;
  const containerPadRight = metrics.containerPadRight;
  const dateLabel = formatDateTime(entry.ClosedAt || entry.CreatedAt);

  // ── icon button metrics ────────────────────────────────────────────────────
  const iconActionSize = Math.max(30, Math.round((isXs ? 30 : isSm ? 32 : 34) * scale));
  const iconActionGap = Math.max(4, Math.round(5 * scale));
  const iconSize = Math.round(iconActionSize * 0.78);

  // ── animated vote transition ──────────────────────────────────────────────
  // Tracks canVote across renders to detect the moment a vote is cast.
  const voteOpacity = useRef(new Animated.Value(!entry.IsCreator && entry.CanVote ? 1 : 0)).current;
  const votedOpacity = useRef(new Animated.Value(!entry.IsCreator && !entry.CanVote ? 1 : 0)).current;
  const approveScale = useRef(new Animated.Value(1)).current;
  const rejectScale = useRef(new Animated.Value(1)).current;
  const prevCanVoteRef = useRef(entry.CanVote);

  useEffect(() => {
    const was = prevCanVoteRef.current;
    prevCanVoteRef.current = entry.CanVote;
    if (was && !entry.CanVote) {
      // Vote registered: dissolve buttons out, spring voted badge in.
      Animated.parallel([
        Animated.timing(voteOpacity, { toValue: 0, duration: 210, useNativeDriver: true }),
        Animated.sequence([
          Animated.delay(140),
          Animated.spring(votedOpacity, { toValue: 1, friction: 4.5, tension: 85, useNativeDriver: true }),
        ]),
      ]).start();
    }
  }, [entry.CanVote, voteOpacity, votedOpacity]);

  const handleApprove = useCallback(() => {
    if (busy || !onApprove) return;
    Animated.sequence([
      Animated.timing(approveScale, { toValue: 0.70, duration: 80, useNativeDriver: true }),
      Animated.spring(approveScale, { toValue: 1, friction: 3, tension: 200, useNativeDriver: true }),
    ]).start();
    onApprove(entry.Id);
  }, [approveScale, busy, entry.Id, onApprove]);

  const handleReject = useCallback(() => {
    if (busy || !onReject) return;
    Animated.sequence([
      Animated.timing(rejectScale, { toValue: 0.70, duration: 80, useNativeDriver: true }),
      Animated.spring(rejectScale, { toValue: 1, friction: 3, tension: 200, useNativeDriver: true }),
    ]).start();
    onReject(entry.Id);
  }, [rejectScale, busy, entry.Id, onReject]);

  return (
    <TouchableOpacity
      activeOpacity={0.86}
      style={[
        styles.container,
        {
          borderColor: withAlpha(palette.uiListBorder, 0.9),
          backgroundColor: withAlpha(palette.uiListBg, 0.88),
          shadowColor: palette.collectorShadow,
          paddingLeft: 0,
          paddingRight: containerPadRight,
          marginHorizontal: horizontalMargin,
          paddingVertical: 0,
        },
      ]}
      onLongPress={onLongPress}
      delayLongPress={delayLongPress}
    >
      <LinearGradient
        colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
        start={{ x: 0.2, y: 0 }}
        end={{ x: 0.8, y: 1 }}
        style={StyleSheet.absoluteFillObject}
      />
      <View style={[styles.headerRow, { minHeight: mediaWidth, gap: metrics.rowGap }]}>
        <View
          style={[
            styles.mediaWrap,
            {
              borderColor: palette.collectorBorderSoft,
              backgroundColor: palette.collectorSurfaceSoft,
              width: mediaWidth,
              height: mediaWidth,
              borderRadius: 0,
            },
          ]}
        >
          {mediaUrl ? (
            <Image source={{ uri: mediaUrl }} style={styles.mediaImage} resizeMode="cover" />
          ) : (
            <ThemedText style={[styles.mediaFallback, { color: palette.collectorTextMeta }]}>Sin imagen</ThemedText>
          )}
        </View>

        <View
          style={[
            styles.contentColumn,
            {
              paddingVertical: 0,
              paddingLeft: metrics.infoPadLeft,
              paddingRight: metrics.infoPadRight,
            },
          ]}
        >
          <View style={[styles.titleSlot, { minHeight: titleBlockMinHeight }]}>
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
              {entityDisplay}
            </ThemedText>
          </View>

          <ThemedText
            style={[
              styles.subTitle,
              { color: palette.collectorAccent, fontSize: tagSize },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {suggestionLine}
          </ThemedText>

          <ThemedText
            style={[
              styles.changeText,
              {
                color: palette.collectorTextMeta,
                fontSize: metaSize,
              },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {changeSummary}
          </ThemedText>
        </View>

        <View
          style={[
            styles.sideColumn,
            {
              width: rightBlockWidth,
            },
          ]}
        >
          <View style={styles.sideTopBlock}>
          {shouldShowCreator ? (
            <ThemedText
              style={[styles.sideStatusTiny, { color: palette.collectorAccent, fontSize: Math.round((isXs ? 9 : 10) * scale) }]}
            >
              Prop.
            </ThemedText>
          ) : (
            /* Animated two-layer zone: vote buttons fade out, voted badge springs in */
            <View style={{ height: iconActionSize + 8, width: '100%', alignItems: 'center', justifyContent: 'center' }}>
              {/* Layer 1 — vote buttons (horizontal: X then ✓) */}
              <Animated.View
                style={[
                  StyleSheet.absoluteFillObject,
                  { opacity: voteOpacity, flexDirection: 'row', gap: iconActionGap, alignItems: 'center', justifyContent: 'center' },
                ]}
              >
                {/* Reject — X */}
                <Animated.View style={{ transform: [{ scale: rejectScale }] }}>
                  <Pressable
                    disabled={busy || !shouldShowVoteActions}
                    onPress={handleReject}
                    style={({ pressed }) => ({
                      width: iconActionSize,
                      height: iconActionSize,
                      alignItems: 'center' as const,
                      justifyContent: 'center' as const,
                      opacity: pressed ? 0.66 : 1,
                    })}
                  >
                    <Ionicons name="close" size={iconSize} color={palette.collectorDanger} />
                  </Pressable>
                </Animated.View>
                {/* Approve — ✓ */}
                <Animated.View style={{ transform: [{ scale: approveScale }] }}>
                  <Pressable
                    disabled={busy || !shouldShowVoteActions}
                    onPress={handleApprove}
                    style={({ pressed }) => ({
                      width: iconActionSize,
                      height: iconActionSize,
                      alignItems: 'center' as const,
                      justifyContent: 'center' as const,
                      opacity: pressed ? 0.66 : 1,
                    })}
                  >
                    <Ionicons name="checkmark" size={iconSize} color={palette.uiBadgeAccentText} />
                  </Pressable>
                </Animated.View>
              </Animated.View>
              {/* Layer 2 — voted confirmation badge (springs in after voting) */}
              <Animated.View
                style={[StyleSheet.absoluteFillObject, { opacity: votedOpacity, alignItems: 'center', justifyContent: 'center' }]}
                pointerEvents="none"
              >
                <Ionicons name="checkmark-circle" size={Math.round(22 * scale)} color={withAlpha(palette.uiBadgeAccentText, 0.85)} />
              </Animated.View>
            </View>
          )}
          </View>

          <ThemedText
            style={[
              styles.dateFooterSide,
              {
                color: palette.collectorTextMeta,
                fontSize: rightDateSize,
              },
            ]}
            numberOfLines={1}
            ellipsizeMode="tail"
          >
            {dateLabel}
          </ThemedText>
        </View>
      </View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  container: {
    borderWidth: 1,
    borderRadius: 16,
    paddingHorizontal: 0,
    paddingVertical: 0,
    gap: 0,
    minHeight: 90,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 18,
    elevation: 5,
    overflow: 'hidden',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'stretch',
    flex: 1,
  },
  mediaWrap: {
    width: 90,
    alignSelf: 'stretch',
    borderRadius: 0,
    borderWidth: 0,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  mediaImage: {
    width: '100%',
    height: '100%',
  },
  mediaFallback: {
    fontSize: 10,
    textAlign: 'center',
    paddingHorizontal: 4,
  },
  contentColumn: {
    flex: 1,
    gap: 0,
    paddingHorizontal: 8,
    justifyContent: 'space-between',
  },
  titleSlot: {
    justifyContent: 'center',
  },
  sideColumn: {
    width: 88,
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 2,
    paddingVertical: 4,
  },
  sideTopBlock: {
    width: '100%',
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
  },
  title: {
    fontSize: 15,
    fontWeight: '600',
    letterSpacing: 0.2,
  },
  subTitle: {
    fontSize: 12,
    fontWeight: '400',
  },
  changeText: {
    fontSize: 11,
    fontWeight: '500',
  },
  badge: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
  },
  sideStatus: {
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
  },
  sideStatusTiny: {
    fontWeight: '700',
    textAlign: 'center',
  },
  meta: {
    fontSize: 12,
  },
  dateFooter: {
    fontSize: 12,
    textAlign: 'center',
  },
  dateFooterSide: {
    fontSize: 10,
    textAlign: 'center',
    fontWeight: '500',
    marginBottom: 0,
    width: '100%',
  },
  sideActions: {
    flexDirection: 'column',
    justifyContent: 'center',
    alignItems: 'center',
  },
  sideAction: {
    borderWidth: 1,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sideActionText: {
    fontSize: 11,
    fontWeight: '700',
  },
  sideActionMainText: {
    fontWeight: '700',
  },
  sideActionSubText: {
    fontWeight: '500',
  },
});
