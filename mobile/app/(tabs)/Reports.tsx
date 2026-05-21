import { governanceApi, profileApi, Role, tradingApi, wikiApi } from '@collexionis/lib';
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
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stats, setStats] = useState<Record<string, number>>({});

  const isSystem = user?.role === Role.SYSTEM;

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!isSystem) {
      setStats({});
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);

      const [profiles, transactions, disputes, suggestions, governance, serviceHealth] = await Promise.all([
        localFirst<any>({
          key: `@profile/adminProfiles:250`,
          fetcher: () => profileApi.getAdminProfiles({ page: 1, limit: 250 }),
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
          key: `@wiki/adminSuggestions:250`,
          fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 250 }),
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

      const tx = Array.isArray(transactions) ? transactions : [];
      const sugg = Array.isArray(suggestions?.items) ? suggestions.items : [];
      const healthyServices = Array.isArray(serviceHealth) ? serviceHealth.filter((entry) => entry.status === 'ok').length : 0;
      const totalServices = Array.isArray(serviceHealth) ? serviceHealth.length : 0;

      setStats({
        users: Number(profiles?.total || 0),
        transactions: tx.length,
        openDisputes: Array.isArray(disputes) ? disputes.length : 0,
        suggestions: sugg.length,
        approved: sugg.filter((entry: any) => String(entry?.Status || '').toUpperCase() === 'APPROVED').length,
        governance: Array.isArray(governance) ? governance.length : 0,
        unreadNotifications: unreadCount,
        servicesUp: healthyServices,
        servicesTotal: totalServices,
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo construir reporte');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystem]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Reports" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={[styles.header, { borderColor: palette.steelGray, backgroundColor: `${palette.card}66` }]}>
        <ThemedText style={[styles.headerTitle, { color: palette.ivoryWhite }]}>Reportes Ejecutivos</ThemedText>
        <ThemedText style={[styles.headerSubtitle, { color: palette.textSecondary }]}>Visibilidad para seguimiento y control</ThemedText>
      </View>
      <View style={styles.list}>
        {Object.entries(stats).map(([k, v]) => (
          <View key={k} style={[styles.row, { borderColor: palette.steelGray }]}>
            <ThemedText style={[styles.key, { color: palette.textSecondary }]}>{k}</ThemedText>
            <ThemedText style={[styles.value, { color: palette.ivoryWhite }]}>{v}</ThemedText>
          </View>
        ))}
      </View>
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
  key: { fontSize: 13, textTransform: 'capitalize' },
  value: { fontSize: 21, fontWeight: '700' },
});
