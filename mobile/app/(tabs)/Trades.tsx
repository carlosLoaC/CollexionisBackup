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
  const [marketItems, setMarketItems] = useState<any[]>([]);
  const [myOffers, setMyOffers] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);

      console.log('[Trades] Loading with actorUserId:', actorUserId);

      const [market, offersRaw] = await Promise.all([
        localFirst<any>({
          key: `@trading/marketplace:ForTrade:80`,
          fetcher: () => tradingApi.getMarketplace({ status: ['ForTrade'], limit: 80 }),
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch((err) => {
          console.log('[Trades] getMarketplace error:', err);
          return { Items: [] };
        }),
        localFirst<any[]>({
          key: `@trading/myOffers:${actorUserId}`,
          fetcher: () => tradingApi.getMyOffersModel(undefined, 1, 80),
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
          onLocalHit: (value) => setMyOffers(Array.isArray(value) ? value : []),
        }).catch((err) => {
          console.log('[Trades] getMyOffers error:', err);
          return [];
        }),
      ]);
      const marketItems = Array.isArray((market as any)?.Items)
        ? (market as any).Items
        : Array.isArray((market as any)?.items)
          ? (market as any).items
          : [];
      setMarketItems(marketItems);
      setMyOffers(Array.isArray(offersRaw) ? offersRaw : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar intercambios');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Trades" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Mercado ForTrade</ThemedText>
        <ThemedText style={styles.meta}>Publicaciones: {marketItems.length} · Mis ofertas: {myOffers.length}</ThemedText>
      </View>
      {marketItems.slice(0, 50).map((entry, index) => (
        <View key={String(entry?.id || `trade-${index}`)} style={styles.card}>
          <ThemedText style={styles.title}>{entry?.name || 'Item para intercambio'}</ThemedText>
          <ThemedText style={styles.meta}>Estado: {entry?.status || 'ForTrade'} · Rareza: {entry?.rarity || 'N/A'}</ThemedText>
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
