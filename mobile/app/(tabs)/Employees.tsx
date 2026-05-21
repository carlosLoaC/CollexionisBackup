import { Colors } from '@/constants/globals';
import { profileApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [leaderboard, setLeaderboard] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const list = await localFirst<any[]>({
        key: `@profile/leaderboard:100`,
        fetcher: () => profileApi.getLeaderboard(100) as Promise<any[]>,
        staleMs: 30 * 60_000,
        force: mode === 'refresh',
      }).catch(() => []);
      setLeaderboard(Array.isArray(list) ? list : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar colaboradores');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Employees" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Equipo conectado</ThemedText>
        <ThemedText style={styles.meta}>Sesión actual: {user?.email || 'N/A'}</ThemedText>
      </View>
      {leaderboard.slice(0, 30).map((entry, index) => (
        <View key={entry?.id || entry?.actorId || `emp-${index}`} style={styles.card}>
          <ThemedText style={styles.title}>#{index + 1} {entry?.displayName || entry?.username || 'Usuario'}</ThemedText>
          <ThemedText style={styles.meta}>XP: {entry?.xp || entry?.score || 0}</ThemedText>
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
