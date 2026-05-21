import { Colors } from '@/constants/globals';
import { Role, tradingApi, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

type EventRow = { id: string; type: string; action: string; date: string };

export default function Screen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<EventRow[]>([]);
  const isSystem = user?.role === Role.SYSTEM;

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!isSystem) {
      setRows([]);
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const [sugg, tx, disputes] = await Promise.all([
        localFirst<any>({
          key: `@wiki/adminSuggestions:80`,
          fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 80 }),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any[]>({
          key: `@trading/adminTransactions`,
          fetcher: () => tradingApi.getAdminTransactionsModel() as Promise<any[]>,
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any[]>({
          key: `@trading/adminDisputes:all`,
          fetcher: () => tradingApi.getAdminDisputesModel() as Promise<any[]>,
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
      ]);
      const events: EventRow[] = [];
      for (const entry of Array.isArray(sugg?.items) ? sugg.items : []) {
        events.push({
          id: `wiki-${entry?.id}`,
          type: 'WIKI',
          action: `Suggestion ${entry?.status || 'UNKNOWN'}`,
          date: String(entry?.updatedAt || entry?.createdAt || new Date().toISOString()),
        });
      }
      for (const entry of Array.isArray(tx) ? tx : []) {
        events.push({
          id: `tx-${entry?.id}`,
          type: 'TX',
          action: `Transaction ${entry?.status || 'UNKNOWN'}`,
          date: String(entry?.updatedAt || entry?.createdAt || new Date().toISOString()),
        });
      }
      for (const entry of Array.isArray(disputes) ? disputes : []) {
        events.push({
          id: `dispute-${entry?.id}`,
          type: 'DISPUTE',
          action: `Dispute ${entry?.status || 'UNKNOWN'}`,
          date: String(entry?.updatedAt || entry?.createdAt || new Date().toISOString()),
        });
      }
      events.sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime());
      setRows(events.slice(0, 120));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar auditoría');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystem]);

  useEffect(() => { void load('initial'); }, [load]);

  return (
    <ApiDataTab title="menu.items.Audit" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {rows.map((row) => (
        <View key={row.id} style={styles.card}>
          <ThemedText style={styles.title}>{row.type} · {row.action}</ThemedText>
          <ThemedText style={styles.subtitle}>{new Date(row.date).toLocaleString()}</ThemedText>
        </View>
      ))}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: Colors.petrolio.steelGray, borderRadius: 12, padding: 10, gap: 2 },
  title: { fontWeight: '700', fontSize: 12 },
  subtitle: { fontSize: 12, opacity: 0.8 },
});
