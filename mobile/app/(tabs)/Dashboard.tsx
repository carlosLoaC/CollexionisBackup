import { governanceApi, inventoryApi, profileApi, Role, tradingApi, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useState } from 'react';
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
  const dashboardWelcome = useTabWelcomeContent('Dashboard');

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) return;
    const role = user?.role;
    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);

      if (role === Role.SYSTEM) {
        const [profiles, tx, disputes, suggestions, governance, serviceHealth] = await Promise.all([
          localFirst<any>({
            key: `@profile/adminProfiles:200`,
            fetcher: () => profileApi.getAdminProfiles({ page: 1, limit: 200 }),
            staleMs: 15 * 60_000,
            force: mode === 'refresh',
          }).catch(() => ({ items: [], total: 0 })),
          localFirst<any[]>({
            key: `@trading/adminTransactions`,
            fetcher: () => tradingApi.getAdminTransactionsModel() as Promise<any[]>,
            staleMs: 5 * 60_000,
            force: mode === 'refresh',
          }).catch(() => []),
          localFirst<any[]>({
            key: `@trading/adminDisputes:OPEN`,
            fetcher: () => tradingApi.getAdminDisputesModel('OPEN') as Promise<any[]>,
            staleMs: 5 * 60_000,
            force: mode === 'refresh',
          }).catch(() => []),
          localFirst<any>({
            key: `@wiki/adminSuggestions:200`,
            fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 200 }),
            staleMs: 10 * 60_000,
            force: mode === 'refresh',
          }).catch(() => ({ items: [] })),
          localFirst<any[]>({
            key: `@governance/suggestions:global`,
            fetcher: () => governanceApi.listSuggestions() as Promise<any[]>,
            staleMs: 10 * 60_000,
            force: mode === 'refresh',
          }).catch(() => []),
          fetchAllServicesHealth().catch(() => []),
        ]);
        const profileItems = Array.isArray(profiles?.items) ? profiles.items : [];
        const healthyServices = Array.isArray(serviceHealth) ? serviceHealth.filter((entry) => entry.status === 'ok').length : 0;
        const totalServices = Array.isArray(serviceHealth) ? serviceHealth.length : 0;
        setStats({
          users: Number(profiles?.total || profileItems.length || 0),
          activeUsers: profileItems.filter((entry: any) => String(entry?.actor?.status || '') === 'ACTIVE').length,
          transactions: Array.isArray(tx) ? tx.length : 0,
          openDisputes: Array.isArray(disputes) ? disputes.length : 0,
          pendingWiki: Array.isArray(suggestions?.items) ? suggestions.items.length : 0,
          governance: Array.isArray(governance) ? governance.length : 0,
          unreadNotifications: unreadCount,
          servicesUp: healthyServices,
          servicesTotal: totalServices,
        });
      } else {
        const [collections, items, offers, tx, votingFeed, serviceHealth] = await Promise.all([
          localFirst<any>({
            key: `@inventory/myCollections200:${actorUserId}`,
            fetcher: () => inventoryApi.getMyCollections(undefined, 1, 200),
            staleMs: 10 * 60_000,
            force: mode === 'refresh',
          }).catch(() => ({ items: [] })),
          localFirst<any>({
            key: `@inventory/myItems200:${actorUserId}`,
            fetcher: () => inventoryApi.getMyItems(undefined, 1, 200),
            staleMs: 10 * 60_000,
            force: mode === 'refresh',
          }).catch(() => ({ items: [] })),
          localFirst<any[]>({
            key: `@trading/myOffers:${actorUserId}`,
            fetcher: () => tradingApi.getMyOffersModel(undefined, 1, 100),
            staleMs: 5 * 60_000,
            force: mode === 'refresh',
          }).catch(() => []),
          localFirst<any[]>({
            key: `@trading/myTransactions:${actorUserId}`,
            fetcher: () => tradingApi.getMyTransactionsModel(undefined) as Promise<any[]>,
            staleMs: 5 * 60_000,
            force: mode === 'refresh',
          }).catch(() => []),
          localFirst<any[]>({
            key: `@governance/myVotingFeed:${actorUserId}`,
            fetcher: () => governanceApi.listMyVotingFeed() as Promise<any[]>,
            staleMs: 10 * 60_000,
            force: mode === 'refresh',
          }).catch(() => []),
          fetchAllServicesHealth().catch(() => []),
        ]);
        const collectionsLen = Array.isArray(collections) ? collections.length : (Array.isArray(collections?.items) ? collections.items.length : 0);
        const itemsLen = Array.isArray(items) ? items.length : (Array.isArray(items?.items) ? items.items.length : 0);
        const offersLen = Array.isArray(offers) ? offers.length : 0;
        const txLen = Array.isArray(tx) ? tx.length : 0;
        const healthyServices = Array.isArray(serviceHealth) ? serviceHealth.filter((entry) => entry.status === 'ok').length : 0;
        const totalServices = Array.isArray(serviceHealth) ? serviceHealth.length : 0;
        setStats({
          collections: collectionsLen,
          items: itemsLen,
          offers: offersLen,
          transactions: txLen,
          votingFeed: Array.isArray(votingFeed) ? votingFeed.length : 0,
          unreadNotifications: unreadCount,
          servicesUp: healthyServices,
          servicesTotal: totalServices,
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar dashboard');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId, user?.role]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const statEntries = Object.entries(stats);

  return (
    <ApiDataTab title="menu.items.Dashboard" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {statEntries.length === 0 ? null : (
        <>
          <View style={[styles.header, { borderColor: palette.steelGray, backgroundColor: `${palette.card}66` }]}>
            <ThemedText style={[styles.headerTitle, { color: palette.ivoryWhite }]}>Resumen General</ThemedText>
            <ThemedText style={[styles.headerSubtitle, { color: palette.textSecondary }]}>Estado operativo y actividad consolidada</ThemedText>
          </View>
          <View style={styles.list}>
            {statEntries.map(([key, value]) => (
              <View key={key} style={[styles.row, { borderColor: palette.steelGray }]}>
                <ThemedText style={[styles.rowKey, { color: palette.textSecondary }]}>{key}</ThemedText>
                <ThemedText style={[styles.rowValue, { color: palette.ivoryWhite }]}>{value}</ThemedText>
              </View>
            ))}
          </View>
        </>
      )}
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
  list: { gap: 2 },
  row: {
    borderBottomWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowKey: { fontSize: 13, textTransform: 'capitalize' },
  rowValue: { fontSize: 21, fontWeight: '700' },
});
