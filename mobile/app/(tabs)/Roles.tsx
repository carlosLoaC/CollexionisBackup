import { Colors } from '@/constants/globals';
import { profileApi, Role } from '@collexionis/lib';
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
  const [rows, setRows] = useState<any[]>([]);

  const isSystem = user?.role === Role.SYSTEM;

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!isSystem) {
      setRows([]);
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);
      const response = await localFirst<any>({
        key: `@profile/adminProfiles:200`,
        fetcher: () => profileApi.getAdminProfiles({ page: 1, limit: 200 }),
        staleMs: 15 * 60_000,
        force: mode === 'refresh',
      });
      setRows(Array.isArray(response?.items) ? response.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar roles');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystem]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const distribution = useMemo(() => {
    const map = new Map<string, number>();
    for (const entry of rows) {
      const role = String(entry?.actor?.role || 'UNKNOWN');
      map.set(role, (map.get(role) || 0) + 1);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [rows]);

  return (
    <ApiDataTab title="menu.items.Roles" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {distribution.map(([role, count]) => (
        <View key={role} style={styles.card}>
          <ThemedText style={styles.title}>{role}</ThemedText>
          <ThemedText style={styles.subtitle}>{count} actores</ThemedText>
        </View>
      ))}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderColor: Colors.petrolio.steelGray, borderRadius: 12, padding: 10, gap: 2 },
  title: { fontWeight: '700' },
  subtitle: { fontSize: 12, opacity: 0.8 },
});
