import { Colors } from '@/constants/globals';
import { inventoryApi } from '@collexionis/lib';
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
  const [variants, setVariants] = useState<any[]>([]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const raw = await inventoryApi.getUserItemVersions(actorUserId).catch(() => []);
      setVariants(Array.isArray(raw) ? raw : (Array.isArray((raw as any)?.items) ? (raw as any).items : []));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar variantes');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  return (
    <ApiDataTab title="menu.items.Variants" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')}>
      {variants.slice(0, 80).map((variant, index) => (
        <View key={String(variant?.Id || variant?.id || `var-${index}`)} style={styles.card}>
          <ThemedText style={styles.title}>{variant?.VersionName || variant?.versionName || variant?.Nickname || 'Variante'}</ThemedText>
          <ThemedText style={styles.meta}>{variant?.Condition || variant?.condition || 'N/A'} · {variant?.Status || variant?.status || 'Activo'}</ThemedText>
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
