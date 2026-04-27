import { Role } from '@collexionis/lib';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { fetchAllServicesHealth, ServiceHealthRow } from '@/utils/service-health';

export default function Screen() {
  const palette = useThemePalette();
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ServiceHealthRow[]>([]);
  const isSystem = user?.role === Role.SYSTEM;

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!isSystem) {
      setRows([]);
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const result = await fetchAllServicesHealth();
      setRows(result);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar health');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystem]);

  useEffect(() => { void load('initial'); }, [load]);

  return (
    <ApiDataTab title="menu.items.Health" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {rows.map((row) => (
        <View key={row.service} style={[styles.card, { borderColor: palette.steelGray }]}>
          <ThemedText style={styles.title}>{row.service.toUpperCase()}</ThemedText>
          <ThemedText style={[styles.subtitle, { color: row.status === 'ok' ? palette.accent : palette.destructive }]}>{row.status.toUpperCase()}</ThemedText>
          <ThemedText style={styles.subtitle}>Uptime: {row.uptime ? Math.floor(row.uptime) : 0}s</ThemedText>
        </View>
      ))}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  card: { borderWidth: 1, borderRadius: 12, padding: 10, gap: 2 },
  title: { fontWeight: '700' },
  subtitle: { fontSize: 12, opacity: 0.8 },
});
