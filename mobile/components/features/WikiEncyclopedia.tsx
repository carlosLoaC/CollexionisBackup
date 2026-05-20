/**
 * WikiEncyclopedia — generic, encyclopedic renderer for any Wiki entity.
 *
 * Single template that adapts to: Collection / Item / ItemVersion / Tag /
 * Type / Publisher. The shape of the API payload is uniform, so this
 * component renders headline → hero image → narrative prose → key stats →
 * cross-link cards (publisher, tag, type, siblings, items, versions) → and
 * — for auditable types — the full chronological timeline of approved /
 * AUTO events. Designed to feel like a Wikipedia article: centered media,
 * generous whitespace, narrative-first.
 *
 * The component is intentionally read-only and side-effect free. Any
 * cross-link tap calls `onOpenEntity(focus)` so the parent decides how to
 * route (typically: `useWiki().openEntity`).
 */
import { wikiApi } from '@collexionis/lib';
import { ThemedText } from '@/components/ui/themed-text';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Ionicons } from '@expo/vector-icons';
import type { WikiEntityFocus, WikiEntityType } from '@/contexts/WikiContext';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { CachedImage } from '../ui/CachedImage';

type Props = {
  focus: WikiEntityFocus;
  onOpenEntity: (focus: WikiEntityFocus) => void;
  onClose: () => void;
};

type WikiPayload = {
  entityType: string;
  entityId: string;
  header: any;
  narrative: string[];
  related: Record<string, any>;
  timeline: Array<{
    Id: string;
    Field: string;
    NewValue: any;
    PreviousValue: any;
    Source: string;
    ActorType: string;
    Status: string;
    Reason: string | null;
    CreatedAt: string;
  }>;
};

export function WikiEncyclopedia({ focus, onOpenEntity, onClose }: Props) {
  const palette = useThemePalette();
  const [data, setData] = useState<WikiPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const apiType = useMemo<'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'collectionType' | 'publisher'>(() => {
    return focus.type as any;
  }, [focus.type]);

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const payload = await wikiApi.getEntityWiki(apiType, focus.id, { limit: 250 });
      if ((payload as any)?.error) {
        setError((payload as any).error);
        setData(null);
      } else {
        setData(payload as unknown as WikiPayload);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la información de Wiki');
      setData(null);
    } finally {
      setLoading(false);
    }
  }, [apiType, focus.id]);

  useEffect(() => {
    void fetchData();
  }, [fetchData]);

  const handleOpen = useCallback(
    (type: WikiEntityType, id: string | undefined | null) => {
      const trimmed = String(id || '').trim();
      if (!trimmed) return;
      onOpenEntity({ type, id: trimmed });
    },
    [onOpenEntity],
  );

  if (loading) {
    return (
      <View style={[styles.center, { paddingVertical: 64 }]}>
        <ActivityIndicator color={palette.accentGold} />
      </View>
    );
  }
  if (error || !data) {
    return (
      <View style={styles.errorBlock}>
        <ThemedText style={[styles.errorText, { color: palette.textSecondary }]}>
          {error || 'No hay información disponible para este elemento.'}
        </ThemedText>
        <Pressable onPress={onClose} style={[styles.backBtn, { borderColor: palette.uiListBorder }]}>
          <ThemedText style={{ color: palette.textSecondary }}>Volver</ThemedText>
        </Pressable>
      </View>
    );
  }

  const { header, related, narrative, timeline, entityType } = data;
  const title = header?.name || header?.versionName || header?.legalName || 'Sin título';
  const heroImage =
    header?.imageUrl ||
    header?.thumbnailUrl ||
    header?.logoUrl ||
    header?.iconUrl ||
    related?.collection?.imageUrl ||
    null;

  const subtitle = buildSubtitle(entityType, header, related);

  return (
    <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
      {/* Top bar */}
      <View style={styles.topBar}>
        <Pressable onPress={onClose} style={({ pressed }) => [styles.topBtn, { opacity: pressed ? 0.6 : 1 }]}>
          <Ionicons name="arrow-back" size={20} color={palette.textPrimary} />
          <ThemedText style={[styles.topBtnText, { color: palette.textPrimary }]}>Wiki</ThemedText>
        </Pressable>
        <ThemedText style={[styles.entityTypeBadge, { color: palette.collectorTextMeta, borderColor: withAlpha(palette.uiListBorder, 0.6) }]}>
          {humanizeEntityType(entityType)}
        </ThemedText>
      </View>

      {/* Title + subtitle */}
      <View style={styles.headBlock}>
        <ThemedText style={[styles.title, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>{title}</ThemedText>
        {subtitle ? (
          <ThemedText style={[styles.subtitle, { color: palette.textSecondary }]}>{subtitle}</ThemedText>
        ) : null}
      </View>

      {/* Hero image, centered article-style */}
      {heroImage ? (
        <View style={styles.heroWrap}>
          <CachedImage source={{ uri: heroImage }} style={styles.hero} resizeMode="contain" />
          {header?.description ? (
            <ThemedText style={[styles.heroCaption, { color: palette.collectorTextMeta }]} numberOfLines={3}>
              {header.description}
            </ThemedText>
          ) : null}
        </View>
      ) : null}

      {/* Narrative (prose) */}
      {narrative?.length ? (
        <View style={styles.section}>
          <SectionHeading palette={palette} label="Resumen" />
          {narrative.map((line, idx) => (
            <ThemedText key={idx} style={[styles.prose, { color: palette.textPrimary }]}>
              {line}
            </ThemedText>
          ))}
        </View>
      ) : null}

      {/* Cross-links: publisher / tag / type / parent */}
      <CrossLinks
        palette={palette}
        related={related}
        onOpen={handleOpen}
      />

      {/* Description block (long form) */}
      {header?.description && (entityType !== 'COLLECTION' || !heroImage) ? (
        <View style={styles.section}>
          <SectionHeading palette={palette} label="Descripción" />
          <ThemedText style={[styles.prose, { color: palette.textPrimary }]}>{header.description}</ThemedText>
        </View>
      ) : null}

      {/* Stats (only for entities that carry market stats) */}
      {hasMarketStats(header) ? (
        <View style={styles.section}>
          <SectionHeading palette={palette} label="Mercado" />
          <StatsGrid palette={palette} header={header} />
        </View>
      ) : null}

      {/* Sibling lists */}
      <SiblingBlock
        palette={palette}
        title="Items destacados"
        rows={related?.items}
        type="item"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Versiones"
        rows={related?.versions || related?.siblingVersions}
        type="itemVersion"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Más en este tag"
        rows={related?.topCollectionsInTag}
        type="collection"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Más de este tipo"
        rows={related?.topCollectionsInType}
        type="collection"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Items hermanos"
        rows={related?.siblingItems}
        type="item"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Colecciones bajo este tag"
        rows={entityType === 'COLLECTION_TAG' ? related?.collections : null}
        type="collection"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Colecciones de este tipo"
        rows={entityType === 'COLLECTION_TYPE' ? related?.collections : null}
        type="collection"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Colecciones publicadas"
        rows={entityType === 'PUBLISHER' ? related?.collections : null}
        type="collection"
        onOpen={handleOpen}
      />
      <SiblingBlock
        palette={palette}
        title="Tags asociados"
        rows={related?.tags || related?.childTags}
        type="collectionTag"
        onOpen={handleOpen}
      />

      {/* Timeline (audit) — only for auditable types */}
      {timeline?.length ? (
        <View style={styles.section}>
          <SectionHeading palette={palette} label="Cronología" />
          {timeline.map((event) => (
            <View
              key={event.Id}
              style={[
                styles.timelineRow,
                { borderColor: withAlpha(palette.uiListBorder, 0.5), backgroundColor: withAlpha(palette.uiListBg, 0.7) },
              ]}
            >
              <ThemedText style={[styles.timelineDate, { color: palette.collectorTextMeta }]}>
                {formatDate(event.CreatedAt)}
              </ThemedText>
              <ThemedText style={[styles.timelineField, { color: palette.collectorTextHeading }]}>
                {event.Field}
              </ThemedText>
              <ThemedText style={[styles.timelineSource, { color: palette.textSecondary }]}>
                {event.Source} · {event.ActorType}
              </ThemedText>
              {event.Reason ? (
                <ThemedText style={[styles.prose, { color: palette.textPrimary, marginTop: 4 }]} numberOfLines={3}>
                  {event.Reason}
                </ThemedText>
              ) : null}
            </View>
          ))}
        </View>
      ) : null}

      <View style={{ height: 32 }} />
    </ScrollView>
  );
}

// ============================================================================
// Helpers + sub-components
// ============================================================================

function SectionHeading({ palette, label }: { palette: any; label: string }) {
  return (
    <View style={styles.sectionHeading}>
      <ThemedText style={[styles.sectionTitle, { color: palette.collectorTextHeading, fontFamily: Fonts.serif }]}>
        {label}
      </ThemedText>
      <View style={[styles.sectionRule, { backgroundColor: withAlpha(palette.collectorBorderSoft, 0.32) }]} />
    </View>
  );
}

function CrossLinks({
  palette,
  related,
  onOpen,
}: {
  palette: any;
  related: Record<string, any>;
  onOpen: (type: WikiEntityType, id?: string | null) => void;
}) {
  const entries: Array<{ type: WikiEntityType; label: string; row: any }> = [];
  if (related?.publisher) entries.push({ type: 'publisher', label: 'Editorial', row: related.publisher });
  if (related?.collectionType) entries.push({ type: 'collectionType', label: 'Tipo', row: related.collectionType });
  if (related?.collectionTag) entries.push({ type: 'collectionTag', label: 'Tag', row: related.collectionTag });
  if (related?.parentTag) entries.push({ type: 'collectionTag', label: 'Tag padre', row: related.parentTag });
  if (related?.collection) entries.push({ type: 'collection', label: 'Colección', row: related.collection });
  if (related?.item) entries.push({ type: 'item', label: 'Item', row: related.item });

  if (!entries.length) return null;

  return (
    <View style={styles.section}>
      <SectionHeading palette={palette} label="Contexto" />
      <View style={styles.crossLinkGrid}>
        {entries.map((e) => {
          const img = e.row?.imageUrl || e.row?.logoUrl || e.row?.iconUrl;
          return (
            <Pressable
              key={`${e.type}:${e.row?.id}`}
              onPress={() => onOpen(e.type, e.row?.id)}
              style={({ pressed }) => [
                styles.crossLink,
                {
                  borderColor: withAlpha(palette.uiListBorder, 0.7),
                  backgroundColor: withAlpha(palette.uiListBg, pressed ? 0.95 : 0.78),
                },
              ]}
            >
              {img ? (
                <CachedImage source={{ uri: img }} style={styles.crossLinkImage} resizeMode="cover" />
              ) : (
                <View style={[styles.crossLinkImage, { backgroundColor: withAlpha(palette.uiListHover, 0.6) }]} />
              )}
              <View style={styles.crossLinkInfo}>
                <ThemedText style={[styles.crossLinkLabel, { color: palette.collectorTextMeta }]}>{e.label}</ThemedText>
                <ThemedText style={[styles.crossLinkName, { color: palette.collectorTextHeading }]} numberOfLines={2}>
                  {e.row?.name || e.row?.versionName || '—'}
                </ThemedText>
              </View>
              <Ionicons name="chevron-forward" size={16} color={palette.collectorTextMeta} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function SiblingBlock({
  palette,
  title,
  rows,
  type,
  onOpen,
}: {
  palette: any;
  title: string;
  rows: any[] | undefined | null;
  type: WikiEntityType;
  onOpen: (type: WikiEntityType, id?: string | null) => void;
}) {
  if (!rows || !rows.length) return null;
  return (
    <View style={styles.section}>
      <SectionHeading palette={palette} label={title} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.siblingRow}>
        {rows.map((r) => {
          const img = r.imageUrl || r.thumbnailUrl;
          return (
            <Pressable
              key={String(r.id)}
              onPress={() => onOpen(type, r.id)}
              style={({ pressed }) => [
                styles.siblingCard,
                {
                  borderColor: withAlpha(palette.uiListBorder, 0.6),
                  backgroundColor: withAlpha(palette.uiListBg, pressed ? 0.95 : 0.78),
                },
              ]}
            >
              {img ? (
                <CachedImage source={{ uri: img }} style={styles.siblingImage} resizeMode="cover" />
              ) : (
                <View style={[styles.siblingImage, { backgroundColor: withAlpha(palette.uiListHover, 0.5) }]} />
              )}
              <ThemedText style={[styles.siblingName, { color: palette.collectorTextHeading }]} numberOfLines={2}>
                {r.name || r.versionName}
              </ThemedText>
              {Number(r.totalOwners) > 0 ? (
                <ThemedText style={[styles.siblingMeta, { color: palette.collectorTextMeta }]}>
                  {r.totalOwners} coleccionistas
                </ThemedText>
              ) : null}
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

function StatsGrid({ palette, header }: { palette: any; header: any }) {
  const cur = header?.marketPriceCurrency || header?.lastTransactionCurrency || '';
  const stats: Array<{ label: string; value: string }> = [];
  pushStat(stats, 'Coleccionistas', header?.totalOwners);
  pushStat(stats, 'Transacciones', header?.totalTransactionsCount);
  pushMoney(stats, 'Volumen', header?.totalVolumeTraded, cur);
  pushMoney(stats, 'Mín.', header?.marketPriceMin, cur);
  pushMoney(stats, 'Máx.', header?.marketPriceMax, cur);
  pushMoney(stats, 'Prom.', header?.marketPriceAvg, cur);
  pushMoney(stats, 'Mediana', header?.marketPriceMedian, cur);
  pushMoney(stats, 'Última', header?.lastTransactionPrice, header?.lastTransactionCurrency || cur);

  if (!stats.length) return null;

  return (
    <View style={styles.statGrid}>
      {stats.map((s) => (
        <View
          key={s.label}
          style={[styles.statCell, { borderColor: withAlpha(palette.uiListBorder, 0.5), backgroundColor: withAlpha(palette.uiListBg, 0.6) }]}
        >
          <ThemedText style={[styles.statLabel, { color: palette.collectorTextMeta }]}>{s.label}</ThemedText>
          <ThemedText style={[styles.statValue, { color: palette.collectorTextHeading }]}>{s.value}</ThemedText>
        </View>
      ))}
    </View>
  );
}

function pushStat(stats: Array<{ label: string; value: string }>, label: string, value: any) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return;
  stats.push({ label, value: String(n) });
}

function pushMoney(
  stats: Array<{ label: string; value: string }>,
  label: string,
  value: any,
  currency: string,
) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return;
  stats.push({ label, value: `${n.toFixed(2)} ${currency || ''}`.trim() });
}

function hasMarketStats(header: any): boolean {
  if (!header) return false;
  return (
    Number(header.totalTransactionsCount) > 0 ||
    Number(header.marketPriceCount) > 0 ||
    Number(header.totalOwners) > 0
  );
}

function buildSubtitle(entityType: string, header: any, related: Record<string, any>): string | null {
  const bits: string[] = [];
  if (entityType === 'PUBLISHER' && header?.foundedYear) bits.push(`Fundada en ${header.foundedYear}`);
  if (header?.year) bits.push(`Año ${header.year}`);
  if (related?.publisher?.name && entityType !== 'PUBLISHER') bits.push(related.publisher.name);
  if (related?.collectionType?.name && entityType !== 'COLLECTION_TYPE') bits.push(related.collectionType.name);
  if (related?.collectionTag?.name && entityType !== 'COLLECTION_TAG') bits.push(related.collectionTag.name);
  return bits.length ? bits.join(' · ') : null;
}

function humanizeEntityType(entityType: string): string {
  switch (entityType) {
    case 'COLLECTION': return 'Colección';
    case 'ITEM': return 'Item';
    case 'ITEM_VERSION': return 'Versión';
    case 'COLLECTION_TAG': return 'Tag';
    case 'COLLECTION_TYPE': return 'Tipo';
    case 'PUBLISHER': return 'Editorial';
    default: return entityType;
  }
}

function formatDate(iso: string): string {
  try {
    return new Date(iso).toLocaleDateString('es-CO', { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return iso?.slice(0, 10) || '';
  }
}

const styles = StyleSheet.create({
  scroll: {
    paddingHorizontal: 18,
    paddingTop: 8,
    paddingBottom: 24,
  },
  center: { alignItems: 'center', justifyContent: 'center' },
  errorBlock: { padding: 24, alignItems: 'center', gap: 12 },
  errorText: { fontSize: 13, textAlign: 'center' },
  backBtn: { paddingHorizontal: 16, paddingVertical: 8, borderWidth: 1, borderRadius: 8 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 6,
    marginBottom: 8,
  },
  topBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  topBtnText: { fontSize: 14, fontWeight: '600' },
  entityTypeBadge: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
    borderRadius: 999,
  },
  headBlock: { paddingVertical: 4, alignItems: 'center' },
  title: { fontSize: 26, fontWeight: '700', textAlign: 'center', lineHeight: 32 },
  subtitle: { fontSize: 12, textAlign: 'center', marginTop: 4, fontStyle: 'italic' },
  heroWrap: { alignItems: 'center', marginVertical: 18 },
  hero: { width: '100%', aspectRatio: 1, maxWidth: 360, borderRadius: 8 },
  heroCaption: { fontSize: 11, textAlign: 'center', marginTop: 8, paddingHorizontal: 24, fontStyle: 'italic' },
  section: { marginTop: 14 },
  sectionHeading: { marginBottom: 8 },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  sectionRule: { height: 1, marginTop: 6 },
  prose: { fontSize: 14, lineHeight: 22, marginBottom: 8, textAlign: 'justify' },
  crossLinkGrid: { gap: 8 },
  crossLink: {
    width: '100%',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  crossLinkImage: { width: 44, height: 44, borderRadius: 6 },
  crossLinkLabel: { fontSize: 9, letterSpacing: 0.5, textTransform: 'uppercase' },
  crossLinkName: { fontSize: 13, fontWeight: '600', flexShrink: 1 },
  crossLinkInfo: { flex: 1, gap: 2 },
  siblingRow: { gap: 10, paddingVertical: 4 },
  siblingCard: { width: 128, borderWidth: 1, borderRadius: 10, padding: 8, gap: 6 },
  siblingImage: { width: '100%', aspectRatio: 1, borderRadius: 6 },
  siblingName: { fontSize: 12, fontWeight: '600' },
  siblingMeta: { fontSize: 10 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  statCell: {
    width: '47%',
    flexGrow: 1,
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statLabel: { fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' },
  statValue: { fontSize: 14, fontWeight: '700', marginTop: 2 },
  timelineRow: { borderWidth: 1, borderRadius: 8, padding: 10, marginBottom: 8 },
  timelineDate: { fontSize: 10, letterSpacing: 0.5, textTransform: 'uppercase' },
  timelineField: { fontSize: 13, fontWeight: '600', marginTop: 2 },
  timelineSource: { fontSize: 11, marginTop: 2 },
});
