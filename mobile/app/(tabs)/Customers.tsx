import { Colors } from '@/constants/globals';
import { tradingApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

type CustomerRow = { id: string; offers: number; transactions: number };

export default function Screen() {
  const { user, actorId } = useAuth();
  const actorUserId = actorId || user?.id;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<CustomerRow[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) {
      setLoading(false);
      return;
    }

    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);

      const force = mode === 'refresh';
      const [offersRaw, receivedRaw, transactionsRaw] = await Promise.all([
        localFirst<any[]>({
          key: `@trading/myOffers:${actorUserId}`,
          fetcher: () => tradingApi.getMyOffersModel(undefined, 1, 120),
          staleMs: 5 * 60_000,
          force,
        }).catch(() => []),
        localFirst<any[]>({
          key: `@trading/offersReceived:${actorUserId}`,
          fetcher: () => tradingApi.getOffersReceivedModel(undefined) as Promise<any[]>,
          staleMs: 5 * 60_000,
          force,
        }).catch(() => []),
        localFirst<any[]>({
          key: `@trading/myTransactions:${actorUserId}`,
          fetcher: () => tradingApi.getMyTransactionsModel(undefined) as Promise<any[]>,
          staleMs: 5 * 60_000,
          force,
        }).catch(() => []),
      ]);

      const offers = Array.isArray(offersRaw) ? offersRaw : [];
      const received = Array.isArray(receivedRaw) ? receivedRaw : [];
      const transactions = Array.isArray(transactionsRaw) ? transactionsRaw : [];

      const bucket = new Map<string, CustomerRow>();

      for (const offer of [...offers, ...received]) {
        const id = String(offer?.targetUserId || offer?.counterpartyUserId || offer?.userId || offer?.id || 'cliente-desconocido');
        const current = bucket.get(id) || { id, offers: 0, transactions: 0 };
        current.offers += 1;
        bucket.set(id, current);
      }

      for (const tx of transactions) {
        const counterpart = String(tx?.counterpartyUserId || tx?.initiatorUserId || tx?.id || 'cliente-desconocido');
        const current = bucket.get(counterpart) || { id: counterpart, offers: 0, transactions: 0 };
        current.transactions += 1;
        bucket.set(counterpart, current);
      }

      setRows(Array.from(bucket.values()).sort((a, b) => (b.transactions + b.offers) - (a.transactions + a.offers)).slice(0, 50));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar clientes');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Customers" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {rows.map((row) => (
        <View key={row.id} style={styles.card}>
          <ThemedText style={styles.title}>{row.id}</ThemedText>
          <ThemedText style={styles.meta}>Ofertas: {row.offers} · Transacciones: {row.transactions}</ThemedText>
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
