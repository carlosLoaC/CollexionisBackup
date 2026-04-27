import { Role } from '@collexionis/lib';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
      const values = await fetchAllServicesHealth();
      setRows(values);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar métricas');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystem]);

  useEffect(() => { void load('initial'); }, [load]);

  const totals = useMemo(() => {
    const ok = rows.filter((entry) => entry.status === 'ok');
    return {
      up: ok.length,
      total: rows.length,
      heapUsedMb: ok.reduce((acc, entry) => acc + Number(entry.heapUsed || 0), 0) / 1024 / 1024,
    };
  }, [rows]);

  return (
    <ApiDataTab title="menu.items.Metrics" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={[styles.header, { borderColor: palette.steelGray, backgroundColor: `${palette.card}66` }]}>
        <ThemedText style={[styles.headerTitle, { color: palette.ivoryWhite }]}>Salud de Servicios</ThemedText>
        <ThemedText style={[styles.headerSubtitle, { color: palette.textSecondary }]}>Estado runtime y consumo de memoria</ThemedText>
      </View>
      <View style={styles.summaryRow}>
        <Stat label="UP" value={`${totals.up}/${totals.total}`} palette={palette} />
        <Stat label="Heap" value={`${totals.heapUsedMb.toFixed(1)}MB`} palette={palette} />
      </View>
      {rows.map((entry) => (
        <View key={entry.service} style={[styles.serviceRow, { borderColor: palette.steelGray }]}>
          <View style={styles.serviceLeft}>
            <ThemedText style={[styles.title, { color: palette.ivoryWhite }]}>{entry.service.toUpperCase()}</ThemedText>
            <ThemedText style={[styles.subtitle, { color: palette.textSecondary }]}>Uptime: {entry.uptime ? Math.floor(entry.uptime) : 0}s</ThemedText>
          </View>
          <ThemedText style={[styles.status, { color: entry.status === 'ok' ? palette.accent : '#f87171' }]}>{entry.status.toUpperCase()}</ThemedText>
        </View>
      ))}
    </ApiDataTab>
  );
}

function Stat({ label, value, palette }: { label: string; value: string; palette: ReturnType<typeof useThemePalette> }) {
  return (
    <View style={[styles.stat, { borderColor: palette.steelGray, backgroundColor: `${palette.card}4D` }]}>
      <ThemedText style={[styles.statLabel, { color: palette.textSecondary }]}>{label}</ThemedText>
      <ThemedText style={[styles.statValue, { color: palette.ivoryWhite }]}>{value}</ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  header: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    paddingHorizontal: 12,
    gap: 4,
  },
  headerTitle: { fontSize: 15, fontWeight: '700' },
  headerSubtitle: { fontSize: 12 },
  summaryRow: { flexDirection: 'row', gap: 8 },
  stat: { borderWidth: 1, borderRadius: 8, padding: 8, minWidth: 110 },
  statLabel: { fontSize: 11 },
  statValue: { fontWeight: '700' },
  serviceRow: {
    borderBottomWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  serviceLeft: { gap: 2 },
  title: { fontWeight: '700' },
  subtitle: { fontSize: 12 },
  status: { fontSize: 12, fontWeight: '700' },
});
