import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { applyOptimisticVoteUpdate } from '@/utils/voting-feed';
import { GovernanceVotingFeedSuggestion, governanceApi } from '@collexionis/lib';
import { localFirst, clearLocalSnapshot } from '@/utils/local-first-cache';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { VotingList } from '@/components/features/Voting.list';
import { VotingInspector } from '@/components/overlays/Voting.modal';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { subscribeNotificationsRefresh } from '@/utils/notifications-refresh-events';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';

function formatDate(value?: string) {
  if (!value) return 'sin fecha';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'sin fecha';
  return date.toLocaleDateString('es-ES', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

type VoteDirection = 'APPROVE' | 'REJECT';

export default function VotationsScreen() {
  const palette = useThemePalette();
  const responsive = useCollectorResponsive();
  const { width } = useWindowDimensions();
  const votingListMetrics = getFeatureListMetrics(width, getFeatureDensity(width));
  const router = useRouter();
  const params = useLocalSearchParams<{ suggestionId?: string; openInspector?: string }>();
  const { actorId, user } = useAuth();
  const resolvedActorId = actorId || user?.actorId || null;
  const votationsWelcome = useTabWelcomeContent('Votations');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<GovernanceVotingFeedSuggestion[]>([]);
  const [busySuggestionId, setBusySuggestionId] = useState<string | null>(null);
  const [inspectorVisible, setInspectorVisible] = useState(false);
  const [inspectorOrigin, setInspectorOrigin] = useState<{ x: number; y: number } | null>(null);
  const [inspectorEntry, setInspectorEntry] = useState<GovernanceVotingFeedSuggestion | null>(null);
  const [focusedSuggestionId, setFocusedSuggestionId] = useState<string | null>(null);

  const openInspector = (entry: GovernanceVotingFeedSuggestion, origin: { x: number; y: number }) => {
    setInspectorEntry(entry);
    setInspectorOrigin(origin);
    setInspectorVisible(true);
  };

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!resolvedActorId) {
      if (process.env.NODE_ENV === 'development') {
        console.log('[VotationsTab] skip load: missing actorId', { mode });
      }
      setLoading(false);
      setRows([]);
      setError('No se detectó actor autenticado para cargar votaciones.');
      return;
    }

    try {
      if (process.env.NODE_ENV === 'development') {
        console.log('[VotationsTab] loading voting feed', {
          mode,
          actorId: resolvedActorId,
        });
      }
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);
      const response = await localFirst<any>({
        key: `@governance/votingFeed:all:120:${resolvedActorId}`,
        fetcher: () => governanceApi.listMyVotingFeed({ mode: 'all', limit: 120 }),
        staleMs: 10 * 60_000,
        force: mode === 'refresh',
      });
      const nextRows = Array.isArray(response) ? response : [];
      if (process.env.NODE_ENV === 'development') {
        console.log('[VotationsTab] voting feed loaded', {
          mode,
          actorId: resolvedActorId,
          total: nextRows.length,
          sample: nextRows[0]
            ? {
                id: nextRows[0].Id,
                entityType: nextRows[0].EntityType,
                entityName: nextRows[0].EntityName,
                status: nextRows[0].Status,
              }
            : null,
        });
      }
      setRows(nextRows);
    } catch (e) {
      if (process.env.NODE_ENV === 'development') {
        console.log('[VotationsTab] load error', {
          mode,
          actorId: resolvedActorId,
          message: e instanceof Error ? e.message : String(e),
        });
      }
      setError(e instanceof Error ? e.message : 'No se pudieron cargar votaciones');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [resolvedActorId]);

  useFocusEffect(
    useCallback(() => {
      if (!resolvedActorId) return undefined;

      void load('initial');

      const unsubscribe = subscribeNotificationsRefresh(() => {
        void load('refresh');
      });

      const intervalId = setInterval(() => {
        void load('refresh');
      }, 60_000);

      return () => {
        unsubscribe();
        clearInterval(intervalId);
      };
    }, [load, resolvedActorId]),
  );

  useEffect(() => {
    const suggestionId = String(params?.suggestionId || '').trim();
    const shouldOpenInspector = String(params?.openInspector || '') === '1';
    if (!shouldOpenInspector || !suggestionId) return;
    setFocusedSuggestionId(suggestionId);
  }, [params?.openInspector, params?.suggestionId]);

  useEffect(() => {
    if (!focusedSuggestionId || loading || rows.length === 0) return;

    const target = rows.find((row) => row.Id === focusedSuggestionId);
    if (!target) {
      setError(`No se encontró la sugerencia ${focusedSuggestionId} en tu feed de votaciones.`);
      setFocusedSuggestionId(null);
      router.replace('/(tabs)/Votations');
      return;
    }

    setInspectorEntry(target);
    setInspectorOrigin(null);
    setInspectorVisible(true);
    setFocusedSuggestionId(null);
    router.replace('/(tabs)/Votations');
  }, [focusedSuggestionId, loading, rows, router]);

  const vote = useCallback(
    async (suggestionId: string, direction: VoteDirection) => {
      setBusySuggestionId(suggestionId);
      setError(null);
      setRows((prev) => applyOptimisticVoteUpdate(prev, suggestionId, direction));
      try {
        await governanceApi.voteOnSuggestion(suggestionId, direction);
        void clearLocalSnapshot(`@governance/votingFeed:all:120:${resolvedActorId}`);
        void load('refresh');
      } catch (e) {
        setError(e instanceof Error ? e.message : 'No fue posible registrar el voto');
        await load('refresh');
      } finally {
        setBusySuggestionId(null);
      }
    },
    [load],
  );

  const grouped = useMemo(() => {
    const openStatuses = new Set(['OPEN', 'PENDING_PUBLISHER', 'PENDING_COMMUNITY', 'PENDING_SYSTEM', 'PENDING_EXPERT']);
    const pending = rows.filter((row) => openStatuses.has(row.Status) && (row.CanVote || row.IsCreator));
    const activeVoted = rows.filter((row) => openStatuses.has(row.Status) && !row.CanVote && !row.IsCreator);
    const closed = rows.filter((row) => !openStatuses.has(row.Status));
    return { pending, activeVoted, closed };
  }, [rows]);

  const hasAnyVotes = grouped.pending.length > 0 || grouped.activeVoted.length > 0 || grouped.closed.length > 0;

  const votationsChips = [
    { key: 'pending', icon: 'hand-left' as const, label: '', value: grouped.pending.length, tone: (grouped.pending.length > 0 ? 'cta' : 'info') as 'cta' | 'info' },
    { key: 'active', icon: 'pulse' as const, label: '', value: grouped.activeVoted.length, tone: 'info' as const },
    { key: 'closed', icon: 'archive' as const, label: '', value: grouped.closed.length, tone: 'success' as const },
  ];

  return (
    <ApiDataTab
      title="menu.items.Votations"
      loading={loading}
      refreshing={refreshing}
      error={error}
      onRefresh={() => void load('refresh')}
      header={{ chips: votationsChips }}
      contentContainerStyle={{
        paddingHorizontal: 0,
        gap: Math.max(8, responsive.gap),
        paddingBottom: Math.max(20, responsive.gutter + 8),
      }}
    >
      {hasAnyVotes ? (
        <>
          {/* Pendientes */}
          {grouped.pending.length > 0 && (
            <View style={styles.sectionBlock}>
              <ThemedText
                style={[
                  styles.sectionTitle,
                  {
                    color: palette.textPrimary,
                    paddingHorizontal: votingListMetrics.horizontalMargin,
                  },
                ]}
              >
                Pendientes ({grouped.pending.length})
              </ThemedText>
              <View style={[styles.itemsGroup, { gap: Math.max(8, responsive.gap) }]}>
                {grouped.pending.map((entry) => (
                  <VotingList
                    key={entry.Id}
                    entry={entry}
                    busy={busySuggestionId === entry.Id}
                    onApprove={(id) => void vote(id, 'APPROVE')}
                    onReject={(id) => void vote(id, 'REJECT')}
                    onLongPress={(event) =>
                      openInspector(entry, {
                        x: event.nativeEvent.pageX,
                        y: event.nativeEvent.pageY,
                      })
                    }
                    delayLongPress={180}
                  />
                ))}
              </View>
            </View>
          )}

          {/* Votadas */}
          {grouped.activeVoted.length > 0 && (
            <View style={styles.sectionBlock}>
              <ThemedText
                style={[
                  styles.sectionTitle,
                  {
                    color: palette.textPrimary,
                    paddingHorizontal: votingListMetrics.horizontalMargin,
                  },
                ]}
              >
                Votadas ({grouped.activeVoted.length})
              </ThemedText>
              <View style={[styles.itemsGroup, { gap: Math.max(8, responsive.gap) }]}>
                {grouped.activeVoted.map((entry) => (
                  <VotingList
                    key={entry.Id}
                    entry={entry}
                    busy={busySuggestionId === entry.Id}
                    onApprove={(id) => void vote(id, 'APPROVE')}
                    onReject={(id) => void vote(id, 'REJECT')}
                    onLongPress={(event) =>
                      openInspector(entry, {
                        x: event.nativeEvent.pageX,
                        y: event.nativeEvent.pageY,
                      })
                    }
                    delayLongPress={180}
                  />
                ))}
              </View>
            </View>
          )}

          {/* Cerradas */}
          {grouped.closed.length > 0 && (
            <View style={styles.sectionBlock}>
              <ThemedText
                style={[
                  styles.sectionTitle,
                  {
                    color: palette.textPrimary,
                    paddingHorizontal: votingListMetrics.horizontalMargin,
                  },
                ]}
              >
                Cerradas ({grouped.closed.length})
              </ThemedText>
              <View style={[styles.itemsGroup, { gap: Math.max(8, responsive.gap) }]}>
                {grouped.closed.map((entry) => (
                  <VotingList
                    key={entry.Id}
                    entry={entry}
                    busy={busySuggestionId === entry.Id}
                    onApprove={(id) => void vote(id, 'APPROVE')}
                    onReject={(id) => void vote(id, 'REJECT')}
                    onLongPress={(event) =>
                      openInspector(entry, {
                        x: event.nativeEvent.pageX,
                        y: event.nativeEvent.pageY,
                      })
                    }
                    delayLongPress={180}
                  />
                ))}
              </View>
            </View>
          )}
        </>
      ) : null}
      <VotingInspector
        visible={inspectorVisible}
        origin={inspectorOrigin}
        entry={inspectorEntry}
        onClose={() => {
          setInspectorVisible(false);
          setInspectorOrigin(null);
          setInspectorEntry(null);
        }}
      />
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  sectionBlock: {
    gap: 8,
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    paddingBottom: 4,
  },
  itemsGroup: {
    gap: 8,
  },
});
