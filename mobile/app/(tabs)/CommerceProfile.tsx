import { governanceApi, inventoryApi, profileApi, tradingApi, wikiApi } from '@collexionis/lib';
import { getProfileLocalFirst } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchAllServicesHealth } from '@/utils/service-health';

export default function Screen() {
  const palette = useThemePalette();
  const { user, actorId, authUserId } = useAuth();
  const { unreadCount } = useNotifications();
  const actorUserId = actorId || user?.id;
  const profileAuthUserId = authUserId || user?.id;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profile, setProfile] = useState<any>(null);
  const [totals, setTotals] = useState({
    collections: 0,
    items: 0,
    offers: 0,
    transactions: 0,
    wikiSuggestions: 0,
    governanceSuggestions: 0,
    votingFeed: 0,
    unreadNotifications: 0,
    marketplaceOffers: 0,
    servicesUp: 0,
    servicesTotal: 0,
  });

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!profileAuthUserId || !actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const [me, collectionsRaw, itemsRaw, offersRaw, txRaw, wikiRaw, governanceRaw, votingFeedRaw, marketStatsRaw, serviceHealth] = await Promise.all([
        getProfileLocalFirst(profileAuthUserId, { force: mode === 'refresh' }).catch(() => null),
        localFirst<any>({
          key: `@inventory/myCollections:${actorUserId}`,
          fetcher: () => inventoryApi.getMyCollections(undefined, 1, 120),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any>({
          key: `@inventory/myItems:${actorUserId}`,
          fetcher: () => inventoryApi.getMyItems(undefined, 1, 120),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any[]>({
          key: `@trading/myOffers:${actorUserId}`,
          fetcher: () => tradingApi.getMyOffersModel(undefined, 1, 120),
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any[]>({
          key: `@trading/myTransactions:${actorUserId}`,
          fetcher: () => tradingApi.getMyTransactionsModel(actorUserId) as Promise<any[]>,
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any>({
          key: `@wiki/adminSuggestions:120`,
          fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 120 }),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any[]>({
          key: `@governance/suggestions:global`,
          fetcher: () => governanceApi.listSuggestions() as Promise<any[]>,
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any[]>({
          key: `@governance/myVotingFeed:${actorUserId}`,
          fetcher: () => governanceApi.listMyVotingFeed() as Promise<any[]>,
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any>({
          key: `@trading/marketplaceStats:global`,
          fetcher: () => tradingApi.getMarketplaceStats(),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ totalOffers: 0 })),
        fetchAllServicesHealth().catch(() => []),
      ]);

      const collections = Array.isArray(collectionsRaw)
        ? collectionsRaw
        : (Array.isArray((collectionsRaw as any)?.items) ? (collectionsRaw as any).items : []);
      const items = Array.isArray(itemsRaw)
        ? itemsRaw
        : (Array.isArray((itemsRaw as any)?.items) ? (itemsRaw as any).items : []);
      const offers = Array.isArray(offersRaw) ? offersRaw : [];
      const tx = Array.isArray(txRaw) ? txRaw : [];
      const wikiSuggestions = Array.isArray((wikiRaw as any)?.items) ? (wikiRaw as any).items : [];
      const governanceSuggestions = Array.isArray(governanceRaw) ? governanceRaw : [];
      const healthyServices = Array.isArray(serviceHealth) ? serviceHealth.filter((entry) => entry.status === 'ok').length : 0;
      const totalServices = Array.isArray(serviceHealth) ? serviceHealth.length : 0;

      setProfile(me);
      setTotals({
        collections: collections.length,
        items: items.length,
        offers: offers.length,
        transactions: tx.length,
        wikiSuggestions: wikiSuggestions.length,
        governanceSuggestions: governanceSuggestions.length,
        votingFeed: Array.isArray(votingFeedRaw) ? votingFeedRaw.length : 0,
        unreadNotifications: unreadCount,
        marketplaceOffers: Number((marketStatsRaw as any)?.totalOffers || 0),
        servicesUp: healthyServices,
        servicesTotal: totalServices,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar el perfil comercio');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId, profileAuthUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.CommerceProfile" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={[styles.header, { borderColor: palette.steelGray, backgroundColor: `${palette.card}66` }]}>
        <ThemedText style={[styles.title, { color: palette.ivoryWhite }]}>{profile?.displayName || profile?.username || user?.email || 'Comercio'}</ThemedText>
        <ThemedText style={[styles.subtitle, { color: palette.textSecondary }]}>Rol: {user?.role || 'N/A'}</ThemedText>
      </View>
      <View style={styles.metrics}>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Colecciones</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.collections}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Items</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.items}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Ofertas</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.offers}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Transacciones</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.transactions}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Sugerencias Wiki</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.wikiSuggestions}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Sugerencias Governance</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.governanceSuggestions}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Mi Feed de Votacion</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.votingFeed}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Notificaciones sin leer</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.unreadNotifications}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Marketplace Ofertas</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.marketplaceOffers}</ThemedText>
        </View>
        <View style={[styles.metricRow, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.metricKey, { color: palette.textSecondary }]}>Servicios Arriba</ThemedText>
          <ThemedText style={[styles.metricValue, { color: palette.ivoryWhite }]}>{totals.servicesUp}/{totals.servicesTotal}</ThemedText>
        </View>
      </View>
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  header: { borderWidth: 1, borderRadius: 10, paddingVertical: 12, paddingHorizontal: 12, gap: 4 },
  title: { fontWeight: '700', fontSize: 16 },
  subtitle: { fontSize: 12 },
  metrics: { gap: 2 },
  metricRow: {
    borderBottomWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metricKey: { fontSize: 13 },
  metricValue: { fontSize: 20, fontWeight: '700' },
});
