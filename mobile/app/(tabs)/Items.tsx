import { useTabLayer } from '@/contexts/TabLayerContext';
import { profileApi, Role, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ContentTransition } from '@/components/ui/ContentTransition';
import { ThemedText } from '@/components/ui/themed-text';
import { TabScreen } from '@/components/ui/TabScreen';
import { ServiceErrorCard } from '@/components/ui/ServiceErrorCard';
import { useAuth } from '@/contexts/AuthContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { useCallback, useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type SuggestionRow = {
  entityType: 'publisher' | 'collectionType' | 'collectionTag' | 'collection' | 'item' | 'itemVersion';
  id: string;
  name: string;
  suggestionStatus: string;
  createdAt: string;
};

export default function Screen() {
  const palette = useThemePalette();
  const { contentTopInset, menuHeight, screenHeight } = useTabLayer();
  const { user } = useAuth();
  const [rows, setRows] = useState<SuggestionRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [rejectReasonById, setRejectReasonById] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const globalTopInset = getGlobalTabPreContentInset(contentTopInset, screenHeight);

  const isSystemRole = user?.role === Role.SYSTEM;

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!isSystemRole) {
      setRows([]);
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);
      setSuccess(null);
      const response = await localFirst<any>({
        key: `@wiki/adminSuggestions:120`,
        fetcher: () => wikiApi.getAdminSuggestions({ page: 1, limit: 120 }),
        staleMs: 10 * 60_000,
        force: mode === 'refresh',
      });
      const items: any[] = Array.isArray(response?.items) ? response.items : [];
      setRows(
        items
          .map((entry: any) => {
            const entityType = String(entry?.entityType || 'collection').trim();
            const id = String(entry?.id || '').trim();
            if (!id) return null;
            return {
              entityType: entityType as SuggestionRow['entityType'],
              id,
              name: String(entry?.name || entry?.title || id),
              suggestionStatus: String(entry?.suggestionStatus || entry?.status || 'PENDING'),
              createdAt: String(entry?.createdAt || new Date().toISOString()),
            } as SuggestionRow;
          })
          .filter((entry): entry is SuggestionRow => Boolean(entry))
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar sugerencias');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [isSystemRole]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const runAction = useCallback(
    async (row: SuggestionRow, action: 'approve' | 'reject' | 'recheck' | 'delete') => {
      if (!user?.id) return;
      setBusyId(row.id);
      try {
        const actorId = (await profileApi.resolveActorId(user.id)) || user.id;
        if (action === 'approve') {
          await wikiApi.approveSuggestion(row.entityType, row.id, actorId);
          setSuccess('Sugerencia aprobada');
        } else if (action === 'reject') {
          const reason = (rejectReasonById[row.id] || '').trim();
          if (!reason) {
            setError('Debes escribir motivo de rechazo');
            return;
          }
          await wikiApi.rejectSuggestion(row.entityType, row.id, actorId, reason);
          setSuccess('Sugerencia rechazada');
        } else if (action === 'recheck') {
          await wikiApi.recheckSuggestionSimilarity(row.entityType, row.id);
          setSuccess('Similitud recalculada');
        } else {
          await wikiApi.deleteSuggestion(row.entityType, row.id, true);
          setSuccess('Sugerencia eliminada');
        }
        await load('refresh');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No se pudo ejecutar acción');
      } finally {
        setBusyId(null);
      }
    },
    [load, rejectReasonById, user?.id],
  );

  if (!isSystemRole) {
    return (
      <TabScreen respectLayerSpacing={false}>
        <View style={[styles.center, { backgroundColor: 'transparent' }]}>
          <ThemedText style={{ color: palette.textSecondary }}>Disponible para rol SYSTEM.</ThemedText>
        </View>
      </TabScreen>
    );
  }

  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          {error ? <ServiceErrorCard error={error} onRetry={() => void load('refresh')} tabKey="Items" /> : null}
          {success ? <ThemedText style={[styles.message, { color: palette.accent }]}>{success}</ThemedText> : null}

          <ContentTransition loading={loading}>
            <ScrollView contentContainerStyle={styles.content}>
              <View style={{ height: globalTopInset }} />
              {rows.map((row) => {
                const busy = busyId === row.id;
                return (
                  <View key={`${row.entityType}-${row.id}`} style={[styles.card, { borderColor: palette.steelGray }]}>
                    <ThemedText style={{ color: palette.ivoryWhite, fontWeight: '600' }}>
                      {row.entityType} · {row.name}
                    </ThemedText>
                    <ThemedText style={{ color: palette.textSecondary }}>
                      {row.suggestionStatus} · {new Date(row.createdAt).toLocaleDateString()}
                    </ThemedText>

                    <TextInput
                      value={rejectReasonById[row.id] || ''}
                      onChangeText={(text) => setRejectReasonById((prev) => ({ ...prev, [row.id]: text }))}
                      placeholder="Motivo rechazo"
                      placeholderTextColor={palette.textMuted}
                      style={[styles.input, { borderColor: palette.steelGray, color: palette.ivoryWhite }]}
                    />

                    <View style={styles.actionsRow}>
                      <ActionButton label="Aprobar" disabled={busy} onPress={() => void runAction(row, 'approve')} palette={palette} />
                      <ActionButton label="Rechazar" disabled={busy} onPress={() => void runAction(row, 'reject')} palette={palette} />
                      <ActionButton label="Recheck" disabled={busy} onPress={() => void runAction(row, 'recheck')} palette={palette} />
                      <ActionButton label="Eliminar" disabled={busy} onPress={() => void runAction(row, 'delete')} palette={palette} />
                    </View>
                  </View>
                );
              })}
              <View style={{ height: menuHeight }} />
            </ScrollView>
          </ContentTransition>
        </SafeAreaView>
      </View>
    </TabScreen>
  );
}

function ActionButton({
  label,
  onPress,
  disabled,
  palette,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  palette: ReturnType<typeof useThemePalette>;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.actionBtn,
        { borderColor: palette.steelGray, opacity: pressed || disabled ? 0.7 : 1 },
      ]}
    >
      <ThemedText style={{ color: palette.ivoryWhite, fontSize: 11 }}>{label}</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: 'transparent' },
  safeArea: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 16 },
  message: { paddingHorizontal: 16, marginBottom: 8 },
  content: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
  card: { borderWidth: 1, borderRadius: 12, padding: 12, gap: 8 },
  input: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 13,
  },
  actionsRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  actionBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
});

