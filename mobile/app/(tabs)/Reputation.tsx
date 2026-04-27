import { Colors } from '@/constants/globals';
import { profileApi } from '@collexionis/lib';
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
  const [board, setBoard] = useState<any[]>([]);

  const myRank = useMemo(() => {
    const index = board.findIndex((entry) => String(entry?.authUserId || entry?.id) === String(user?.id));
    return index >= 0 ? index + 1 : null;
  }, [board, user?.id]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const leaderboard = await profileApi.getLeaderboard(100).catch(() => []);
      setBoard(Array.isArray(leaderboard) ? leaderboard : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar reputación');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Reputation" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Posición actual</ThemedText>
        <ThemedText style={styles.meta}>{myRank ? `#${myRank}` : 'Sin ranking aún'}</ThemedText>
      </View>
      {board.slice(0, 30).map((entry, index) => (
        <View key={String(entry?.id || `rank-${index}`)} style={styles.card}>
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
