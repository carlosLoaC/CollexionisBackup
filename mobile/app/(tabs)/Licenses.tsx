import { Colors } from '@/constants/globals';
import { governanceApi, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [gov, setGov] = useState<any[]>([]);
  const [wiki, setWiki] = useState<any[]>([]);

  const licenseEntries = useMemo(
    () => gov.filter((entry) => `${entry?.FieldName || ''} ${entry?.NewValue || ''}`.toLowerCase().includes('license')),
    [gov],
  );

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const [govRaw, wikiRaw] = await Promise.all([
        localFirst<any[]>({
          key: `@governance/suggestions:global`,
          fetcher: () => governanceApi.listSuggestions() as Promise<any[]>,
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any>({
          key: `@wiki/adminSuggestions:100`,
          fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 100 }),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
      ]);
      setGov(Array.isArray(govRaw) ? govRaw : []);
      setWiki(Array.isArray(wikiRaw?.items) ? wikiRaw.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar licencias');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Licenses" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Estado de licenciamiento</ThemedText>
        <ThemedText style={styles.meta}>Propuestas licencia: {licenseEntries.length} · Eventos wiki: {wiki.length}</ThemedText>
      </View>
      {licenseEntries.slice(0, 40).map((entry) => (
        <View key={String(entry?.Id)} style={styles.card}>
          <ThemedText style={styles.title}>{entry?.FieldName || 'Licencia'}</ThemedText>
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
