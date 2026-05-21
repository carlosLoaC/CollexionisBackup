import { Colors } from '@/constants/globals';
import { profileApi, Role } from '@collexionis/lib';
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
        key: `@profile/adminProfiles:120`,
        fetcher: () => profileApi.getAdminProfiles({ page: 1, limit: 120 }),
        staleMs: 15 * 60_000,
        force: mode === 'refresh',
      });
      setRows(Array.isArray(response?.items) ? response.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar usuarios');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystem]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  if (!isSystem) {
    return (
      <ApiDataTab title="menu.items.Users" loading={false}>
        <ThemedText>Disponible solo para SYSTEM.</ThemedText>
      </ApiDataTab>
    );
  }

  return (
    <ApiDataTab title="menu.items.Users" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {rows.map((entry) => (
        <View key={String(entry?.id)} style={styles.card}>
          <ThemedText style={styles.title}>{entry?.displayName || entry?.username || 'Sin nombre'}</ThemedText>
          <ThemedText style={styles.subtitle}>{entry?.actor?.role || '—'} · {entry?.actor?.status || '—'}</ThemedText>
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
