import { Colors } from '@/constants/globals';
import { governanceApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [entries, setEntries] = useState<any[]>([]);

  const promotions = useMemo(
    () => entries.filter((entry) => `${entry?.FieldName || ''} ${entry?.NewValue || ''}`.toLowerCase().includes('promo')),
    [entries],
  );

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const list = await localFirst<any[]>({
        key: `@governance/suggestions:global`,
        fetcher: () => governanceApi.listSuggestions() as Promise<any[]>,
        staleMs: 10 * 60_000,
        force: mode === 'refresh',
      }).catch(() => []);
      setEntries(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar promociones');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Promotions" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Promociones activas detectadas</ThemedText>
        <ThemedText style={styles.meta}>{promotions.length}</ThemedText>
      </View>
      {promotions.slice(0, 50).map((entry) => (
        <View key={String(entry?.Id)} style={styles.card}>
          <ThemedText style={styles.title}>{entry?.FieldName || 'Promoción'}</ThemedText>
          <ThemedText style={styles.meta}>{entry?.NewValue || 'Sin descripción'}</ThemedText>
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
