import { Colors } from '@/constants/globals';
import { inventoryApi } from '@collexionis/lib';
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
  const [products, setProducts] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const raw = await localFirst<any>({
        key: `@inventory/myItems:${actorUserId}`,
        fetcher: () => inventoryApi.getMyItems(undefined, 1, 120),
        staleMs: 10 * 60_000,
        force: mode === 'refresh',
      }).catch(() => ({ items: [] }));
      const list = Array.isArray(raw) ? raw : (Array.isArray((raw as any)?.items) ? (raw as any).items : []);
      setProducts(list);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar productos');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Products" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {products.map((product, index) => (
        <View key={String(product?.id || `prod-${index}`)} style={styles.card}>
          <ThemedText style={styles.title}>{product?.nickname || product?.name || 'Producto'}</ThemedText>
          <ThemedText style={styles.meta}>{product?.status || 'Activo'} · {product?.condition || 'N/A'}</ThemedText>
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
