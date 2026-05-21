import { governanceApi, inventoryApi, tradingApi, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchAllServicesHealth } from '@/utils/service-health';

export default function Screen() {
  const palette = useThemePalette();
  const { user, actorId } = useAuth();
  const { unreadCount } = useNotifications();
  const actorUserId = actorId || user?.id;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Record<string, number>>({});

  const metricList = useMemo(() => Object.entries(stats), [stats]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const [collectionsRaw, itemsRaw, offersRaw, txRaw, suggestions, proposals, votingFeed, marketStats, serviceHealth] = await Promise.all([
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
          fetcher: () => tradingApi.getMyTransactionsModel(undefined) as Promise<any[]>,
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
        }).catch(() => ({ totalOffers: 0, activeOffers: 0, avgPrice: 0 })),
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
      const pendingWiki = (Array.isArray((suggestions as any)?.items) ? (suggestions as any).items : []).filter((entry: any) => entry?.Status === 'PENDING');
      const healthyServices = Array.isArray(serviceHealth) ? serviceHealth.filter((entry) => entry.status === 'ok').length : 0;
      const totalServices = Array.isArray(serviceHealth) ? serviceHealth.length : 0;

      setStats({
        colecciones: collections.length,
        items: items.length,
        ofertas: offers.length,
        transacciones: tx.length,
        wikiPendiente: pendingWiki.length,
        votaciones: Array.isArray(proposals) ? proposals.length : 0,
        miFeedVotacion: Array.isArray(votingFeed) ? votingFeed.length : 0,
        notificacionesSinLeer: unreadCount,
        marketplaceOfertas: Number((marketStats as any)?.totalOffers || 0),
        servicesUp: healthyServices,
        servicesTotal: totalServices,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar analítica');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Analytics" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={[styles.header, { borderColor: palette.steelGray, backgroundColor: `${palette.card}66` }]}>
        <ThemedText style={[styles.headerTitle, { color: palette.ivoryWhite }]}>Analitica de Negocio</ThemedText>
        <ThemedText style={[styles.headerSubtitle, { color: palette.textSecondary }]}>Indicadores para decisiones y priorizacion</ThemedText>
      </View>
      {metricList.map(([key, value]) => (
        <View key={key} style={[styles.row, { borderColor: palette.steelGray }]}>
          <ThemedText style={[styles.key, { color: palette.textSecondary }]}>{key}</ThemedText>
          <ThemedText style={[styles.value, { color: palette.ivoryWhite }]}>{value}</ThemedText>
        </View>
      ))}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  header: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 4,
  },
  headerTitle: { fontSize: 15, fontWeight: '700' },
  headerSubtitle: { fontSize: 12 },
  row: {
    borderBottomWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  key: { fontSize: 13, textTransform: 'capitalize' },
  value: { fontSize: 21, fontWeight: '700' },
});
