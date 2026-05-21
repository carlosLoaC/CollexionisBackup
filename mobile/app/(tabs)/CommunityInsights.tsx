import { Colors } from '@/constants/globals';
import { profileApi, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaders, setLeaders] = useState<any[]>([]);
  const [suggestions, setSuggestions] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const [leadersRaw, suggRaw] = await Promise.all([
        localFirst<any[]>({
          key: `@profile/leaderboard:100`,
          fetcher: () => profileApi.getLeaderboard(100) as Promise<any[]>,
          staleMs: 30 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any>({
          key: `@wiki/adminSuggestions:120`,
          fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 120 }),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
      ]);
      setLeaders(Array.isArray(leadersRaw) ? leadersRaw : []);
      setSuggestions(Array.isArray(suggRaw?.items) ? suggRaw.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar insights');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.CommunityInsights" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Actividad comunitaria</ThemedText>
        <ThemedText style={styles.meta}>Top miembros: {leaders.length} · Sugerencias wiki: {suggestions.length}</ThemedText>
      </View>
      {leaders.slice(0, 20).map((entry, index) => (
        <View key={String(entry?.id || `leader-${index}`)} style={styles.card}>
          <ThemedText style={styles.title}>#{index + 1} {entry?.displayName || entry?.username || 'Usuario'}</ThemedText>
          <ThemedText style={styles.meta}>Score: {entry?.score || entry?.xp || 0}</ThemedText>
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
