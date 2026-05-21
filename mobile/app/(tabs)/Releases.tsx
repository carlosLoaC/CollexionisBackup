import { Colors } from '@/constants/globals';
import { wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [approved, setApproved] = useState<any[]>([]);
  const [pending, setPending] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const [approvedRaw, pendingRaw] = await Promise.all([
        localFirst<any>({
          key: `@wiki/adminSuggestions:APPROVED:100`,
          fetcher: () => wikiApi.getAdminSuggestions({ status: 'APPROVED', page: 1, limit: 100 }),
          staleMs: 15 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
        localFirst<any>({
          key: `@wiki/adminSuggestions:PENDING:100`,
          fetcher: () => wikiApi.getAdminSuggestions({ status: 'PENDING', page: 1, limit: 100 }),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
      ]);
      setApproved(Array.isArray(approvedRaw?.items) ? approvedRaw.items : []);
      setPending(Array.isArray(pendingRaw?.items) ? pendingRaw.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar lanzamientos');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Releases" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Resumen</ThemedText>
        <ThemedText style={styles.meta}>Aprobados: {approved.length} · Pendientes: {pending.length}</ThemedText>
      </View>
      {approved.slice(0, 30).map((entry) => (
        <View key={String(entry?.id)} style={styles.card}>
          <ThemedText style={styles.title}>{entry?.title || entry?.entityType || 'Release'}</ThemedText>
          <ThemedText style={styles.meta}>Aprobado · {new Date(entry?.updatedAt || entry?.createdAt || Date.now()).toLocaleDateString()}</ThemedText>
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
