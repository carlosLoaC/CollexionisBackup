import { Colors } from '@/constants/globals';
import { tradingApi, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ThemedText } from '@/components/ui/themed-text';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

export default function Screen() {
  const { user, actorId } = useAuth();
  const actorUserId = actorId || user?.id;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [openDisputes, setOpenDisputes] = useState<any[]>([]);
  const [pendingSuggestions, setPendingSuggestions] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const [disputesRaw, suggestionsRaw] = await Promise.all([
        localFirst<any[]>({
          key: `@trading/myDisputes:OPEN:${actorUserId}`,
          fetcher: () => tradingApi.getMyDisputesModel(undefined, 'OPEN') as Promise<any[]>,
          staleMs: 5 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []),
        localFirst<any>({
          key: `@wiki/adminSuggestions:PENDING:80`,
          fetcher: () => wikiApi.getAdminSuggestions({ status: 'PENDING', page: 1, limit: 80 }),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => ({ items: [] })),
      ]);
      setOpenDisputes(Array.isArray(disputesRaw) ? disputesRaw : []);
      setPendingSuggestions(Array.isArray(suggestionsRaw?.items) ? suggestionsRaw.items : []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar validaciones');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Validations" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      <View style={styles.card}>
        <ThemedText style={styles.title}>Resumen de validación</ThemedText>
        <ThemedText style={styles.meta}>Disputas abiertas: {openDisputes.length} · Wiki pendiente: {pendingSuggestions.length}</ThemedText>
      </View>
      {openDisputes.slice(0, 30).map((entry) => (
        <View key={String(entry?.id)} style={styles.card}>
          <ThemedText style={styles.title}>Disputa {entry?.id}</ThemedText>
          <ThemedText style={styles.meta}>Estado: {entry?.status} · Razón: {entry?.reason || 'N/A'}</ThemedText>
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
