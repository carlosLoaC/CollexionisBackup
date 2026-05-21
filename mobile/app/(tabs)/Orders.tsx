import { Colors } from '@/constants/globals';
import { tradingApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const { user, actorId } = useAuth();
  const actorUserId = actorId || user?.id;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [orders, setOrders] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const tx = await localFirst<any[]>({
        key: `@trading/myTransactions:${actorUserId}`,
        fetcher: () => tradingApi.getMyTransactionsModel(actorUserId) as Promise<any[]>,
        staleMs: 5 * 60_000,
        force: mode === 'refresh',
        onLocalHit: (value) => setOrders(Array.isArray(value) ? value : []),
      }).catch(() => []);
      setOrders(Array.isArray(tx) ? tx : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar órdenes');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Orders" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {orders.map((order) => (
        <View key={String(order?.id)} style={styles.card}>
          <ThemedText style={styles.title}>Orden {order?.id}</ThemedText>
          <ThemedText style={styles.meta}>Tipo: {order?.type} · Estado: {order?.status}</ThemedText>
        </View>
      ))}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: Colors.petrolio.steelGray, borderRadius: 12, padding: 10, gap: 4 },
  title: { fontSize: 13, fontWeight: '700' },
  meta: { fontSize: 12, opacity: 0.85 },
});
