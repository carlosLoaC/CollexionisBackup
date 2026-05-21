import { Colors } from '@/constants/globals';
import { Role, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collections, setCollections] = useState<any[]>([]);

  const isSystem = user?.role === Role.SYSTEM;

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!isSystem) {
      setCollections([]);
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const response = await localFirst<any>({
        key: `@wiki/collections:120`,
        fetcher: () => wikiApi.getCollections({ page: 1, limit: 120 }),
        staleMs: 30 * 60_000,
        force: mode === 'refresh',
      });
      const items = Array.isArray(response) ? response : (Array.isArray(response?.items) ? response.items : []);
      setCollections(items);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar colecciones');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystem]);

  useEffect(() => { void load('initial'); }, [load]);

  const byPublisher = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of collections) {
      const key = entry?.publisher?.name || entry?.publisherName || 'Sin publisher';
      map.set(key, (map.get(key) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]).slice(0, 10);
  }, [collections]);

  const hasCollections = collections.length > 0;

  return (
    <ApiDataTab title="menu.items.Collections" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {hasCollections ? (
        <>
          <ThemedText style={styles.subtitle}>Total: {collections.length}</ThemedText>
          {byPublisher.map(([publisher, count]) => (
            <View key={publisher} style={styles.card}>
              <ThemedText style={styles.title}>{publisher}</ThemedText>
              <ThemedText style={styles.subtitle}>{count} colecciones</ThemedText>
            </View>
          ))}
        </>
      ) : null}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: Colors.petrolio.steelGray, borderRadius: 12, padding: 10, gap: 2 },
  title: { fontWeight: '700' },
  subtitle: { fontSize: 12, opacity: 0.8 },
});
