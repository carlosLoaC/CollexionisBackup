import { AchievementBadge, AchievementCategoryLabel, dedupeAchievements, getPrimaryProfileBadges, type NormalizedAchievement } from '@/components/features/gamification/AchievementBadge';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { withAlpha } from '@/constants/globals';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { profileApi } from '@collexionis/lib';
import { getMyProfileLocalFirst } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

const RANK_THRESHOLDS = [
  { code: 'AFICIONADO', minXp: 0, maxXp: 999 },
  { code: 'APRENDIZ', minXp: 1000, maxXp: 4999 },
  { code: 'CURADOR', minXp: 5000, maxXp: 14999 },
  { code: 'COLECCIONISTA_AVANZADO', minXp: 15000, maxXp: 34999 },
  { code: 'ESPECIALISTA', minXp: 35000, maxXp: 69999 },
  { code: 'EDITOR', minXp: 70000, maxXp: 119999 },
  { code: 'EXPERTO', minXp: 120000, maxXp: null },
];

function formatDate(value?: string | null, locale?: string) {
  if (!value) return null;
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(locale || 'es', { day: '2-digit', month: 'short', year: 'numeric' }).format(date);
}

function resolveRankProgress(xp: number) {
  const current = RANK_THRESHOLDS.find((entry) => xp >= entry.minXp && (entry.maxXp === null || xp <= entry.maxXp)) || RANK_THRESHOLDS[0];
  const next = RANK_THRESHOLDS.find((entry) => entry.minXp > current.minXp) || null;
  const span = current.maxXp === null ? null : Math.max(1, current.maxXp - current.minXp + 1);
  const progress = span ? Math.max(0, Math.min(1, (xp - current.minXp) / span)) : 1;
  const xpToNext = next ? Math.max(0, next.minXp - xp) : 0;
  return { current, next, progress, xpToNext };
}

export default function AchievementsScreen() {
  const palette = useThemePalette();
  const { t, locale } = useI18n();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [catalog, setCatalog] = useState<NormalizedAchievement[]>([]);
  const [unlocked, setUnlocked] = useState<NormalizedAchievement[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!user?.id) {
      setLoading(false);
      return;
    }

    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);

      setError(null);
      const me = await getMyProfileLocalFirst(user.id, { force: mode === 'refresh' });
      const allAchievements = await localFirst<any[]>({
        key: `@profile/allAchievements`,
        fetcher: () => profileApi.getAllAchievements() as Promise<any[]>,
        staleMs: 24 * 60 * 60_000,
        force: mode === 'refresh',
      }).catch(() => []);
      const profileAchievements = me?.id
        ? await localFirst<any[]>({
            key: `@profile/profileAchievements:${me.id}`,
            fetcher: () => profileApi.getProfileAchievements(me.id as string) as Promise<any[]>,
            staleMs: 30 * 60_000,
            force: mode === 'refresh',
          }).catch(() => me?.profileAchievements || [])
        : me?.profileAchievements || [];

      const unlockedList = dedupeAchievements(Array.isArray(profileAchievements) ? profileAchievements : [], true);
      const unlockedCodes = new Set(unlockedList.map((entry) => entry.code));
      const normalizedCatalog = (Array.isArray(allAchievements) ? allAchievements : []).map((entry) => ({
        id: String(entry?.id || ''),
        code: String(entry?.code || ''),
        name: String(entry?.name || entry?.title || entry?.code || 'Achievement'),
        description: typeof entry?.description === 'string' ? entry.description : null,
        xpReward: Number(entry?.xpReward || 0),
        category: typeof entry?.category === 'string' ? entry.category : 'GENERAL',
      }));
      const catalogList = dedupeAchievements(normalizedCatalog).map((entry) => ({
        ...entry,
        isUnlocked: unlockedCodes.has(entry.code),
      }));

      setProfile(me);
      setUnlocked(unlockedList);
      setCatalog(catalogList);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('gamification.errors.load'));
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [t, user?.id]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const xp = Number(profile?.xp ?? 0);
  const rank = String(profile?.collectorRank || '').toUpperCase();
  const rankProgress = resolveRankProgress(xp);
  const activeRank = rank || rankProgress.current.code;
  const featured = useMemo(() => getPrimaryProfileBadges(unlocked), [unlocked]);
  const unlockedCount = unlocked.length;
  const lockedCount = Math.max(catalog.length - unlockedCount, 0);

  const groupedCatalog = useMemo(() => {
    return catalog.reduce<Record<string, NormalizedAchievement[]>>((acc, entry) => {
      const key = entry.category || 'GENERAL';
      if (!acc[key]) acc[key] = [];
      acc[key].push(entry);
      return acc;
    }, {});
  }, [catalog]);

  return (
    <ApiDataTab
      title="menu.items.Achievements"
      loading={loading}
      refreshing={refreshing}
      error={error}
      onRefresh={() => void load('refresh')}
      contentContainerStyle={styles.content}
    >
      <LinearGradient colors={[palette.uiCardBgTop, palette.uiCardBgBottom]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.heroCard, { borderColor: palette.collectorBorderStrong }]}>
        <View style={styles.heroHeader}>
          <View style={styles.heroCopy}>
            <ThemedText style={[styles.heroKicker, { color: palette.collectorAccent }]}>{t('gamification.hero.kicker')}</ThemedText>
            <ThemedText style={[styles.heroTitle, { color: palette.collectorTextHeading }]}>{t('gamification.hero.title')}</ThemedText>
            <ThemedText style={[styles.heroBody, { color: palette.collectorTextMeta }]}>{t('gamification.hero.body')}</ThemedText>
          </View>
          {featured.pioneer ? <AchievementBadge achievement={featured.pioneer} compact showLabel={false} /> : null}
        </View>

        <View style={styles.statGrid}>
          <StatCard label={t('gamification.stats.xp')} value={String(xp)} palette={palette} />
          <StatCard label={t('gamification.stats.unlocked')} value={String(unlockedCount)} palette={palette} />
          <StatCard label={t('gamification.stats.locked')} value={String(lockedCount)} palette={palette} />
        </View>

        <View style={styles.rankCard}>
          <View style={styles.rankHeader}>
            <ThemedText style={[styles.rankLabel, { color: palette.collectorTextMeta }]}>{t('gamification.rank.current')}</ThemedText>
            <ThemedText style={[styles.rankValue, { color: palette.collectorTextHeading }]}>{t(`gamification.ranks.${activeRank.toLowerCase()}`)}</ThemedText>
          </View>
          <View style={[styles.progressTrack, { backgroundColor: withAlpha(palette.collectorSurfaceSoft, 0.9) }]}>
            <LinearGradient colors={[palette.uiProgressStart, palette.uiProgressEnd]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={[styles.progressFill, { width: `${Math.max(8, rankProgress.progress * 100)}%` }]} />
          </View>
          <ThemedText style={[styles.rankMeta, { color: palette.collectorTextMeta }]}>
            {rankProgress.next
              ? t('gamification.rank.nextUnlock', { xp: rankProgress.xpToNext, rank: t(`gamification.ranks.${rankProgress.next.code.toLowerCase()}`) })
              : t('gamification.rank.maxReached')}
          </ThemedText>
        </View>
      </LinearGradient>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText style={[styles.sectionTitle, { color: palette.collectorTextHeading }]}>{t('gamification.badgesPanel.title')}</ThemedText>
          <ThemedText style={[styles.sectionMeta, { color: palette.collectorTextMeta }]}>{t('gamification.badgesPanel.subtitle')}</ThemedText>
        </View>
        {featured.featured.length > 0 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.badgeRail}>
            {featured.featured.map((entry) => (
              <AchievementBadge key={entry.id} achievement={entry} compact />
            ))}
          </ScrollView>
        ) : (
          <View style={[styles.emptyCard, { borderColor: palette.collectorBorderSoft, backgroundColor: palette.collectorSurfaceAlt }]}>
            <ThemedText style={[styles.emptyText, { color: palette.collectorTextMeta }]}>{t('gamification.badgesPanel.empty')}</ThemedText>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText style={[styles.sectionTitle, { color: palette.collectorTextHeading }]}>{t('gamification.unlocked.title')}</ThemedText>
          <ThemedText style={[styles.sectionMeta, { color: palette.collectorTextMeta }]}>{t('gamification.unlocked.subtitle')}</ThemedText>
        </View>
        {unlocked.length > 0 ? (
          unlocked.map((entry) => {
            const obtainedLabel = formatDate(entry.obtainedAt, locale);
            return (
              <View key={entry.id} style={[styles.listCard, { borderColor: palette.collectorBorderSoft, backgroundColor: palette.collectorSurfaceAlt }]}>
                <AchievementBadge achievement={entry} compact showLabel={false} />
                <View style={styles.listCopy}>
                  <AchievementCategoryLabel achievement={entry} />
                  <ThemedText style={[styles.listTitle, { color: palette.collectorTextHeading }]}>{entry.name}</ThemedText>
                  <ThemedText style={[styles.listBody, { color: palette.collectorTextMeta }]}>{entry.description || t('gamification.descriptionFallback')}</ThemedText>
                </View>
                <View style={styles.listAside}>
                  <ThemedText style={[styles.xpText, { color: palette.collectorAccent }]}>+{entry.xpReward} XP</ThemedText>
                  {obtainedLabel ? <ThemedText style={[styles.dateText, { color: palette.collectorTextMeta }]}>{obtainedLabel}</ThemedText> : null}
                </View>
              </View>
            );
          })
        ) : (
          <View style={[styles.emptyCard, { borderColor: palette.collectorBorderSoft, backgroundColor: palette.collectorSurfaceAlt }]}>
            <ThemedText style={[styles.emptyText, { color: palette.collectorTextMeta }]}>{t('gamification.unlocked.empty')}</ThemedText>
          </View>
        )}
      </View>

      <View style={styles.section}>
        <View style={styles.sectionHeader}>
          <ThemedText style={[styles.sectionTitle, { color: palette.collectorTextHeading }]}>{t('gamification.catalog.title')}</ThemedText>
          <ThemedText style={[styles.sectionMeta, { color: palette.collectorTextMeta }]}>{t('gamification.catalog.subtitle')}</ThemedText>
        </View>
        {Object.entries(groupedCatalog).map(([category, entries]) => (
          <View key={category} style={styles.catalogSection}>
            <ThemedText style={[styles.catalogTitle, { color: palette.collectorTextHeading }]}>{t(`gamification.categories.${category.toLowerCase()}`)}</ThemedText>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.catalogRail}>
              {entries.map((entry) => (
                <AchievementBadge key={entry.id} achievement={entry} muted={!entry.isUnlocked} />
              ))}
            </ScrollView>
          </View>
        ))}
      </View>
    </ApiDataTab>
  );
}

function StatCard({ label, value, palette }: { label: string; value: string; palette: ReturnType<typeof useThemePalette> }) {
  return (
    <View style={[styles.statCard, { borderColor: palette.collectorBorderSoft, backgroundColor: withAlpha(palette.collectorSurface, 0.52) }]}>
      <ThemedText style={[styles.statLabel, { color: palette.collectorTextMeta }]}>{label}</ThemedText>
      <ThemedText style={[styles.statValue, { color: palette.collectorTextHeading }]}>{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: 14,
  },
  heroCard: {
    borderWidth: 1,
    borderRadius: 24,
    padding: 18,
    gap: 18,
  },
  heroHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  heroCopy: {
    flex: 1,
    gap: 6,
  },
  heroKicker: {
    fontSize: 11,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  heroBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  statGrid: {
    flexDirection: 'row',
    gap: 10,
  },
  statCard: {
    flex: 1,
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 4,
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  statValue: {
    fontSize: 20,
    fontWeight: '800',
  },
  rankCard: {
    gap: 8,
  },
  rankHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    gap: 10,
  },
  rankLabel: {
    fontSize: 12,
    fontWeight: '700',
  },
  rankValue: {
    fontSize: 18,
    fontWeight: '800',
  },
  progressTrack: {
    height: 10,
    borderRadius: 999,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 999,
  },
  rankMeta: {
    fontSize: 12,
  },
  section: {
    gap: 10,
  },
  sectionHeader: {
    gap: 3,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
  },
  sectionMeta: {
    fontSize: 12,
  },
  badgeRail: {
    gap: 12,
    paddingRight: 8,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: 18,
    paddingVertical: 16,
    paddingHorizontal: 14,
  },
  emptyText: {
    fontSize: 13,
    lineHeight: 19,
  },
  listCard: {
    borderWidth: 1,
    borderRadius: 20,
    padding: 14,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
  },
  listCopy: {
    flex: 1,
    gap: 6,
  },
  listTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  listBody: {
    fontSize: 13,
    lineHeight: 19,
  },
  listAside: {
    alignItems: 'flex-end',
    gap: 4,
    maxWidth: 90,
  },
  xpText: {
    fontSize: 12,
    fontWeight: '800',
  },
  dateText: {
    fontSize: 11,
    textAlign: 'right',
  },
  catalogSection: {
    gap: 8,
  },
  catalogTitle: {
    fontSize: 14,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  catalogRail: {
    gap: 12,
    paddingRight: 8,
  },
});
