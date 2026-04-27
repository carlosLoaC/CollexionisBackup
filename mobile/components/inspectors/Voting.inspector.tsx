import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Fonts, withAlpha } from '@/constants/globals';
import { governanceApi, GovernanceAuditFeedEntry, GovernanceVotingFeedSuggestion } from '@collexionis/lib';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useRef, useState } from 'react';
import {
    Animated,
    Image,
    Modal,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    View,
} from 'react-native';

type Origin = { x: number; y: number } | null;

type VotingInspectorProps = {
  visible: boolean;
  origin: Origin;
  entry: GovernanceVotingFeedSuggestion | null;
  onClose: () => void;
};

function safeValue(value: unknown): string {
  const text = String(value ?? '').trim();
  return text || '—';
}

function formatDateTime(value?: string) {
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

function describeAuditLine(item: GovernanceAuditFeedEntry): string {
  const actor = item.actor?.raw || item.actor?.id || 'actor-desconocido';
  const action = String(item.action || item.eventType || 'evento').replace(/_/g, ' ').toLowerCase();
  const status = item.suggestion?.status ? ` -> ${item.suggestion.status}` : '';
  return `${formatDateTime(item.timestamp)} · ${actor} · ${action}${status}`;
}

function extractCatalogImages(entry: GovernanceVotingFeedSuggestion | null): Array<{
  url?: string;
  thumbnailUrl?: string;
  altText?: string;
  caption?: string;
  isPrimary?: boolean;
  sortOrder?: number;
}> {
  if (!entry || entry.fieldName !== 'catalogImages') return [];
  const payload = entry.payload as { catalogImages?: unknown } | undefined;
  if (!payload || !Array.isArray(payload.catalogImages)) return [];

  return payload.catalogImages
    .map((row) => (row && typeof row === 'object' ? (row as any) : null))
    .filter(
      (
        row,
      ): row is {
        url?: string;
        thumbnailUrl?: string;
        altText?: string;
        caption?: string;
        isPrimary?: boolean;
        sortOrder?: number;
      } => !!row,
    );
}

export function VotingInspector({ visible, origin, entry, onClose }: VotingInspectorProps) {
  const palette = useThemePalette();
  const [auditRows, setAuditRows] = useState<GovernanceAuditFeedEntry[]>([]);
  const [auditLoading, setAuditLoading] = useState(false);
  const [auditError, setAuditError] = useState<string | null>(null);

  const scale = useRef(new Animated.Value(0.92)).current;
  const translateX = useRef(new Animated.Value(0)).current;
  const translateY = useRef(new Animated.Value(0)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    translateX.setValue(0);
    translateY.setValue(origin ? 18 : 24);
    scale.setValue(1);
    opacity.setValue(0);

    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 150, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 140, useNativeDriver: true }),
      Animated.timing(translateX, { toValue: 0, duration: 210, useNativeDriver: true }),
      Animated.timing(translateY, { toValue: 0, duration: 180, useNativeDriver: true }),
    ]).start();
  }, [visible, origin, opacity, scale, translateX, translateY]);

  useEffect(() => {
    if (!visible || !entry?.id) return;
    let alive = true;

    const loadAudit = async () => {
      setAuditLoading(true);
      setAuditError(null);
      try {
        const response = await governanceApi.getSuggestionAuditTimeline(entry.id, { page: 1, limit: 30 });
        if (!alive) return;
        setAuditRows(Array.isArray(response?.items) ? response.items : []);
      } catch (error) {
        if (!alive) return;
        setAuditRows([]);
        setAuditError(error instanceof Error ? error.message : 'No se pudo cargar la bitacora de auditoria');
      } finally {
        if (alive) setAuditLoading(false);
      }
    };

    void loadAudit();
    return () => {
      alive = false;
    };
  }, [entry?.id, visible]);

  if (!entry) return null;

  const stageLabel =
    entry.reviewStage === 'PUBLISHER_REVIEW'
      ? 'Publisher review'
      : entry.reviewStage === 'SYSTEM_REVIEW'
        ? 'System review'
        : entry.reviewStage === 'EXPERT_REVIEW'
          ? 'Expert review'
          : 'Community voting';

  const mediaUrl = String(entry.entityImageUrl || '').trim();
          const suggestedImages = extractCatalogImages(entry);

  return (
    <Modal visible={visible} transparent onRequestClose={onClose} animationType="fade">
      <View style={styles.overlay} pointerEvents="box-none">
        <TouchableOpacity
          style={[styles.backdrop, { backgroundColor: withAlpha(palette.background, 0.74) }]}
          activeOpacity={1}
          onPress={onClose}
        />

        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: palette.collectorSurface,
              borderColor: withAlpha(palette.collectorBorderSoft, 0.6),
              opacity,
              transform: [{ translateX }, { translateY }, { scale }],
            },
          ]}
        >
          <View style={styles.headerMedia}>
            {mediaUrl ? (
              <Image source={{ uri: mediaUrl }} style={styles.headerImage} resizeMode="cover" />
            ) : (
              <View style={[styles.headerImage, { backgroundColor: withAlpha(palette.obsidianBlack, 0.9) }]} />
            )}
            <LinearGradient
              colors={['transparent', withAlpha(palette.collectorSurface, 0.95)]}
              start={{ x: 0.5, y: 0 }}
              end={{ x: 0.5, y: 1 }}
              style={StyleSheet.absoluteFillObject}
            />
            <TouchableOpacity
              style={[styles.closeBtn, { backgroundColor: withAlpha(palette.obsidianBlack, 0.48), borderColor: withAlpha(palette.collectorBorderSoft, 0.44) }]}
              onPress={onClose}
            >
              <Ionicons name="close" size={16} color={palette.collectorTextMeta} />
            </TouchableOpacity>

            <View style={styles.headerCopy}>
              <Text style={[styles.eyebrow, { color: palette.pastelGold }]}>VOTATION DETAIL</Text>
              <Text style={[styles.title, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]} numberOfLines={2}>
                {safeValue(entry.entityName)}
              </Text>
              <Text style={[styles.subtitle, { color: palette.collectorTextMeta }]} numberOfLines={2}>
                {safeValue(entry.entityLabel)} · {safeValue(entry.fieldName)}
              </Text>
            </View>
          </View>

          <ScrollView style={styles.bodyScroll} contentContainerStyle={styles.body} showsVerticalScrollIndicator={false}>
            {/* ── 1  Estado y etapa ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionAccent, { backgroundColor: palette.pastelGold }]} />
                <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Estado y etapa</Text>
              </View>
              <View style={styles.pillRow}>
                <View style={[styles.pill, { borderColor: withAlpha(palette.collectorBorderSoft, 0.55), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.6) }]}>
                  <Text style={[styles.pillKey, { color: palette.collectorTextMeta }]}>Estado</Text>
                  <Text style={[styles.pillVal, { color: palette.collectorTextHeading }]}>{safeValue(entry.status)}</Text>
                </View>
                <View style={[styles.pill, { borderColor: withAlpha(palette.collectorBorderSoft, 0.55), backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.6) }]}>
                  <Text style={[styles.pillKey, { color: palette.collectorTextMeta }]}>Etapa</Text>
                  <Text style={[styles.pillVal, { color: palette.collectorTextHeading }]}>{stageLabel}</Text>
                </View>
                <View style={[styles.pill, {
                  borderColor: withAlpha(entry.votes.userVoted ? palette.uiBadgeAccentText : palette.collectorBorderSoft, entry.votes.userVoted ? 0.55 : 0.45),
                  backgroundColor: withAlpha(entry.votes.userVoted ? palette.uiBadgeAccentText : palette.collectorSurfaceSoft, entry.votes.userVoted ? 0.1 : 0.5),
                }]}>
                  <Text style={[styles.pillKey, { color: palette.collectorTextMeta }]}>Tu voto</Text>
                  <Text style={[styles.pillVal, { color: entry.votes.userVoted ? palette.uiBadgeAccentText : palette.collectorTextBody }]}>
                    {entry.votes.userVoteType === 'APPROVE' ? 'Aprobado ✓' : entry.votes.userVoteType === 'REJECT' ? 'Rechazado ✗' : entry.canVote ? 'Pendiente' : '—'}
                  </Text>
                </View>
              </View>
            </View>

            {/* ── 2  Votación ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionAccent, { backgroundColor: palette.uiBadgeAccentText }]} />
                <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Votación</Text>
              </View>

              <View style={styles.voteBarRow}>
                <Text style={[styles.voteBarLabel, { color: palette.uiBadgeAccentText }]}>Sí</Text>
                <View style={[styles.voteBarTrack, { backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.12) }]}>
                  <View style={[styles.voteBarFill, { width: `${entry.votes.yesPercent}%`, backgroundColor: palette.uiBadgeAccentText }]} />
                </View>
                <Text style={[styles.voteBarPct, { color: palette.uiBadgeAccentText }]}>{entry.votes.yesPercent}%</Text>
              </View>

              <View style={styles.voteBarRow}>
                <Text style={[styles.voteBarLabel, { color: palette.collectorDanger }]}>No</Text>
                <View style={[styles.voteBarTrack, { backgroundColor: withAlpha(palette.collectorDanger, 0.12) }]}>
                  <View style={[styles.voteBarFill, { width: `${entry.votes.noPercent}%`, backgroundColor: palette.collectorDanger }]} />
                </View>
                <Text style={[styles.voteBarPct, { color: palette.collectorDanger }]}>{entry.votes.noPercent}%</Text>
              </View>

              <View style={styles.voteBarRow}>
                <Text style={[styles.voteBarLabel, { color: palette.collectorTextMeta }]}>?</Text>
                <View style={[styles.voteBarTrack, { backgroundColor: withAlpha(palette.collectorTextMeta, 0.12) }]}>
                  <View style={[styles.voteBarFill, { width: `${entry.votes.missingPercent}%`, backgroundColor: withAlpha(palette.collectorTextMeta, 0.38) }]} />
                </View>
                <Text style={[styles.voteBarPct, { color: palette.collectorTextMeta }]}>{entry.votes.missingPercent}%</Text>
              </View>

              <Text style={[styles.voteBarCounts, { color: palette.collectorTextMeta }]}>
                {entry.votes.approve} a favor · {entry.votes.reject} en contra · {entry.votes.missing} pendientes · audiencia {entry.votes.audienceSize}
              </Text>
            </View>

            {/* ── 3  Propuesta ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionAccent, { backgroundColor: palette.collectorAccent }]} />
                <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Propuesta</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Entidad</Text>
                <Text style={[styles.fieldValue, { color: palette.collectorTextBody }]} numberOfLines={2}>{safeValue(entry.entityName || entry.entityId)}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Tipo</Text>
                <Text style={[styles.fieldValue, { color: palette.collectorTextBody }]}>{safeValue(entry.entityType)}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Tabla / Campo</Text>
                <Text style={[styles.fieldValue, { color: palette.collectorTextBody }]} numberOfLines={1}>{safeValue(entry.tableName)} / {safeValue(entry.fieldName)}</Text>
              </View>
              {entry.fieldName !== 'catalogImages' ? (
                <View style={{ gap: 6, marginTop: 2 }}>
                  <View style={[styles.diffBlock, { backgroundColor: withAlpha(palette.collectorDanger, 0.08), borderWidth: 1, borderColor: withAlpha(palette.collectorDanger, 0.22) }]}>
                    <Text style={[styles.diffLabel, { color: palette.collectorDanger }]}>Antes</Text>
                    <Text style={[styles.diffValue, { color: withAlpha(palette.collectorTextBody, 0.72) }]}>{safeValue(entry.oldValue)}</Text>
                  </View>
                  <View style={[styles.diffBlock, { backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.08), borderWidth: 1, borderColor: withAlpha(palette.uiBadgeAccentText, 0.25) }]}>
                    <Text style={[styles.diffLabel, { color: palette.uiBadgeAccentText }]}>Propuesto</Text>
                    <Text style={[styles.diffValue, { color: palette.collectorTextBody }]}>{safeValue(entry.newValue)}</Text>
                  </View>
                </View>
              ) : (
                <Text style={[styles.diffValue, { color: palette.collectorTextBody }]}>
                  {`Se propone reemplazar la galería de imágenes con ${suggestedImages.length} imagen(es).`}
                </Text>
              )}
            </View>

            {/* ── 4  Imágenes propuestas (solo catalogImages) ── */}
            {entry.fieldName === 'catalogImages' && suggestedImages.length > 0 ? (
              <View style={styles.section}>
                <View style={styles.sectionHeader}>
                  <View style={[styles.sectionAccent, { backgroundColor: palette.pastelGold }]} />
                  <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Imágenes propuestas</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.imagesRow}>
                  {suggestedImages.map((image, index) => {
                    const imgUrl = String(image.thumbnailUrl || image.url || '').trim();
                    return (
                      <View key={`${imgUrl || 'img'}-${index}`} style={styles.imageCard}>
                        {imgUrl ? (
                          <Image source={{ uri: imgUrl }} style={styles.imagePreview} resizeMode="cover" />
                        ) : (
                          <View style={[styles.imagePreview, styles.imageFallback]}>
                            <Text style={[styles.diffValue, { color: palette.collectorTextMeta }]}>Sin URL</Text>
                          </View>
                        )}
                        <Text style={[styles.imageMeta, { color: palette.collectorTextMeta }]} numberOfLines={1}>
                          {image.isPrimary ? 'Principal' : `#${index + 1}`}
                        </Text>
                      </View>
                    );
                  })}
                </ScrollView>
              </View>
            ) : null}

            {/* ── 5  Línea de tiempo ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionAccent, { backgroundColor: withAlpha(palette.collectorTextMeta, 0.55) }]} />
                <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Línea de tiempo</Text>
              </View>
              {([
                { icon: 'time-outline', label: 'Creado', value: formatDateTime(entry.createdAt) },
                { icon: 'lock-closed-outline', label: 'Cerrado', value: formatDateTime(entry.closedAt) },
                { icon: 'checkmark-done-outline', label: 'Aplicado', value: entry.appliedAt ? formatDateTime(entry.appliedAt) : 'Pendiente' },
                { icon: 'flag-outline', label: 'Resultado', value: safeValue(entry.status) },
              ] as const).map((row) => (
                <View key={row.label} style={styles.timelineRow}>
                  <Ionicons name={row.icon} size={14} color={palette.collectorTextMeta} />
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta, flex: 0.7 }]}>{row.label}</Text>
                  <Text style={[styles.fieldValue, { color: palette.collectorTextBody }]}>{row.value}</Text>
                </View>
              ))}
            </View>

            {/* ── 6  Participación ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionAccent, { backgroundColor: withAlpha(palette.collectorAccent, 0.75) }]} />
                <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Participación</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Sugerido por</Text>
                <Text style={[styles.fieldValue, { color: palette.collectorTextBody }]} numberOfLines={1}>{safeValue(entry.proposedBy)}</Text>
              </View>
              {entry.publisherReviewerId ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Reviewer</Text>
                  <Text style={[styles.fieldValue, { color: palette.collectorTextBody }]} numberOfLines={1}>{safeValue(entry.publisherReviewerId)}</Text>
                </View>
              ) : null}
              {entry.reasonRejection ? (
                <View style={styles.fieldRow}>
                  <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Motivo rechazo</Text>
                  <Text style={[styles.fieldValue, { color: palette.collectorDanger }]} numberOfLines={2}>{safeValue(entry.reasonRejection)}</Text>
                </View>
              ) : null}
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>¿Puede votar?</Text>
                <Text style={[styles.fieldValue, { color: entry.canVote ? palette.uiBadgeAccentText : palette.collectorTextMeta }]}>{entry.canVote ? 'Sí' : 'No'}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>¿Es creador?</Text>
                <Text style={[styles.fieldValue, { color: palette.collectorTextBody }]}>{entry.isCreator ? 'Sí' : 'No'}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Último voto</Text>
                <Text style={[styles.fieldValue, { color: withAlpha(palette.collectorTextBody, 0.6) }]}>{formatDateTime((entry as any).latestVoteAt)}</Text>
              </View>
            </View>

            {/* ── 7  Técnico ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionAccent, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.5) }]} />
                <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Técnico</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>ID sugerencia</Text>
                <Text style={[styles.fieldValue, { color: withAlpha(palette.collectorTextBody, 0.55) }]} numberOfLines={1} ellipsizeMode="middle">{safeValue(entry.id)}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Entidad ID</Text>
                <Text style={[styles.fieldValue, { color: withAlpha(palette.collectorTextBody, 0.55) }]} numberOfLines={1} ellipsizeMode="middle">{safeValue(entry.entityId)}</Text>
              </View>
              <View style={styles.fieldRow}>
                <Text style={[styles.fieldLabel, { color: palette.collectorTextMeta }]}>Tabla / Campo</Text>
                <Text style={[styles.fieldValue, { color: withAlpha(palette.collectorTextBody, 0.55) }]} numberOfLines={1}>{safeValue(entry.tableName)} / {safeValue(entry.fieldName)}</Text>
              </View>
            </View>

            {/* ── 8  Bitácora de auditoría ── */}
            <View style={styles.section}>
              <View style={styles.sectionHeader}>
                <View style={[styles.sectionAccent, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.5) }]} />
                <Text style={[styles.sectionTitle, { color: palette.collectorTextMeta }]}>Bitácora de auditoría</Text>
              </View>
              {auditLoading ? (
                <View style={styles.auditLoaderWrap}>
                  <BrandedLoader size="sm" />
                  <Text style={[styles.auditText, { color: palette.collectorTextBody }]}>Cargando eventos...</Text>
                </View>
              ) : auditError ? (
                <Text style={[styles.auditText, { color: palette.collectorDanger }]}>Error: {auditError}</Text>
              ) : auditRows.length > 0 ? (
                auditRows.map((event) => (
                  <View key={event.id} style={[styles.auditEntry, { borderBottomWidth: 0.5, borderBottomColor: withAlpha(palette.collectorBorderSoft, 0.18) }]}>
                    <Ionicons name="ellipse" size={6} color={withAlpha(palette.collectorTextMeta, 0.45)} style={{ marginTop: 5 }} />
                    <Text style={[styles.auditText, { color: palette.collectorTextBody }]}>{describeAuditLine(event)}</Text>
                  </View>
                ))
              ) : (
                <Text style={[styles.auditText, { color: withAlpha(palette.collectorTextBody, 0.5) }]}>Sin eventos de auditoría para esta sugerencia.</Text>
              )}
            </View>
          </ScrollView>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  // ── modal frame ───────────────────────────────────────────────────────────
  overlay: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  backdrop: { ...StyleSheet.absoluteFillObject },
  card: {
    width: '94%',
    height: '86%',
    maxHeight: '86%',
    borderWidth: 1,
    borderRadius: 22,
    overflow: 'hidden',
  },
  // ── header ────────────────────────────────────────────────────────────────
  headerMedia: { height: 212, position: 'relative', justifyContent: 'flex-end' },
  headerImage: { ...StyleSheet.absoluteFillObject },
  closeBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCopy: { paddingHorizontal: 18, paddingBottom: 14, gap: 4 },
  eyebrow: { fontSize: 10, fontWeight: '700', letterSpacing: 1.2, textTransform: 'uppercase' },
  title: { fontSize: 24, lineHeight: 30, fontWeight: '700' },
  subtitle: { fontSize: 13, lineHeight: 18, fontWeight: '500' },
  // ── scroll body ───────────────────────────────────────────────────────────
  bodyScroll: { flex: 1 },
  body: { paddingHorizontal: 16, paddingVertical: 12, gap: 6 },
  // ── sections ──────────────────────────────────────────────────────────────
  section: {
    borderRadius: 13,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: 'rgba(255,255,255,0.032)',
    gap: 10,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sectionAccent: { width: 3, height: 13, borderRadius: 2 },
  sectionTitle: { fontSize: 10, fontWeight: '700', letterSpacing: 1.3, textTransform: 'uppercase' },
  // ── pills row ─────────────────────────────────────────────────────────────
  pillRow: { flexDirection: 'row', gap: 7, flexWrap: 'wrap' },
  pill: { flex: 1, minWidth: 80, borderWidth: 1, borderRadius: 10, paddingHorizontal: 10, paddingVertical: 8, gap: 3 },
  pillKey: { fontSize: 9, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase' },
  pillVal: { fontSize: 13, fontWeight: '700' },
  // ── field rows ────────────────────────────────────────────────────────────
  fieldRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10, minHeight: 26 },
  fieldLabel: { fontSize: 11, letterSpacing: 0.2, flex: 1, paddingTop: 1 },
  fieldValue: { fontSize: 12, fontWeight: '600', flex: 1.5, textAlign: 'right' },
  // ── vote bars ─────────────────────────────────────────────────────────────
  voteBarRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  voteBarLabel: { fontSize: 11, fontWeight: '700', width: 22 },
  voteBarTrack: { flex: 1, height: 7, borderRadius: 4, overflow: 'hidden' },
  voteBarFill: { height: '100%', borderRadius: 4 },
  voteBarPct: { fontSize: 11, fontWeight: '700', width: 40, textAlign: 'right' },
  voteBarCounts: { fontSize: 10, textAlign: 'center', marginTop: 1 },
  // ── diff blocks ───────────────────────────────────────────────────────────
  diffBlock: { borderRadius: 8, paddingHorizontal: 10, paddingVertical: 8, gap: 4 },
  diffLabel: { fontSize: 9, fontWeight: '700', letterSpacing: 0.9, textTransform: 'uppercase' },
  diffValue: { fontSize: 12, fontWeight: '500', lineHeight: 18 },
  // ── timeline ──────────────────────────────────────────────────────────────
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 8 },
  // ── image gallery ─────────────────────────────────────────────────────────
  imagesRow: { gap: 10, paddingVertical: 2 },
  imageCard: { width: 96, gap: 4 },
  imagePreview: { width: 96, height: 96, borderRadius: 8, backgroundColor: 'rgba(255,255,255,0.06)' },
  imageFallback: { alignItems: 'center', justifyContent: 'center' },
  imageMeta: { fontSize: 10, fontWeight: '600' },
  // ── audit trail ───────────────────────────────────────────────────────────
  auditEntry: { flexDirection: 'row', alignItems: 'flex-start', gap: 6, paddingVertical: 4 },
  auditText: { flex: 1, fontSize: 11, lineHeight: 16, fontWeight: '400' },
  auditLoaderWrap: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
});
