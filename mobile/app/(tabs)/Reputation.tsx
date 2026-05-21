import { Colors, Fonts, withAlpha } from '@/constants/globals';
import { profileApi } from '@collexionis/lib';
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
  const [board, setBoard] = useState<any[]>([]);

  const myRank = useMemo(() => {
    const index = board.findIndex((entry) => String(entry?.authUserId || entry?.id) === String(user?.id));
    return index >= 0 ? index + 1 : null;
  }, [board, user?.id]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      const leaderboard = await localFirst<any[]>({
        key: `@profile/leaderboard:100`,
        fetcher: () => profileApi.getLeaderboard(100) as Promise<any[]>,
        staleMs: 30 * 60_000,
        force: mode === 'refresh',
      }).catch(() => []);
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

  const myEntry = useMemo(() => board.find((e) => String(e?.authUserId || e?.id) === String(user?.id)), [board, user?.id]);
  const reputationChips = [
    { key: 'rank', icon: 'trophy' as const, label: 'Posición', value: myRank ?? '—', tone: (myRank && myRank <= 10 ? 'success' : 'cta') as 'cta' | 'success' },
    { key: 'score', icon: 'flash' as const, label: 'Score', value: myEntry?.score ?? myEntry?.xp ?? 0, tone: 'info' as const },
    { key: 'total', icon: 'people' as const, label: 'Coleccionistas', value: board.length, tone: 'info' as const },
  ];

  return (
    <ApiDataTab title="menu.items.Reputation" loading={loading} refreshing={refreshing} error={error} onRefresh={() => void load('refresh')} header={{ chips: reputationChips }}>
      <View style={styles.heroCard}>
        <ThemedText style={styles.eyebrow}>POSICIÓN ACTUAL</ThemedText>
        <ThemedText style={styles.heroValue}>{myRank ? `#${myRank}` : '—'}</ThemedText>
        <View style={styles.rule} />
        <ThemedText style={styles.heroMeta}>
          {myEntry?.displayName || myEntry?.username || 'Sin ranking aún'}
          {myEntry?.score || myEntry?.xp ? `  ·  ${myEntry?.score || myEntry?.xp} pts` : ''}
        </ThemedText>
      </View>

      {board.length > 0 ? (
        <View style={styles.ledger}>
          <ThemedText style={styles.eyebrow}>LEADERBOARD</ThemedText>
          {board.slice(0, 30).map((entry, index) => {
            const isMe = String(entry?.authUserId || entry?.id) === String(user?.id);
            const rank = index + 1;
            return (
              <View
                key={String(entry?.id || `rank-${index}`)}
                style={[styles.row, index === 0 && styles.rowFirst, isMe && styles.rowMe]}
              >
                <ThemedText style={[styles.rank, rank <= 3 && styles.rankPodium]}>
                  {String(rank).padStart(2, '0')}
                </ThemedText>
                <ThemedText style={styles.rowName} numberOfLines={1}>
                  {entry?.displayName || entry?.username || 'Usuario'}
                </ThemedText>
                <ThemedText style={styles.rowScore}>{entry?.score || entry?.xp || 0}</ThemedText>
              </View>
            );
          })}
        </View>
      ) : null}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: withAlpha(Colors.petrolio.accentGold, 0.35),
    backgroundColor: withAlpha(Colors.petrolio.accentGold, 0.04),
    borderRadius: 14,
    paddingVertical: 22,
    paddingHorizontal: 20,
    gap: 6,
    marginBottom: 14,
  },
  heroValue: {
    fontFamily: Fonts.serif,
    fontSize: 44,
    lineHeight: 48,
    color: Colors.petrolio.ivoryWhite,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },
  heroMeta: {
    fontSize: 11,
    letterSpacing: 1.2,
    color: Colors.petrolio.textSecondary,
    opacity: 0.85,
  },
  rule: {
    marginTop: 4,
    marginBottom: 6,
    width: 32,
    height: 1,
    backgroundColor: withAlpha(Colors.petrolio.accentGold, 0.6),
  },
  ledger: { marginTop: 4, paddingTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: withAlpha(Colors.petrolio.ivoryWhite, 0.1),
    gap: 12,
  },
  rowFirst: { borderTopWidth: 0 },
  rowMe: {
    backgroundColor: withAlpha(Colors.petrolio.accentGold, 0.06),
    borderRadius: 8,
    paddingHorizontal: 10,
  },
  rank: {
    fontFamily: Fonts.serif,
    fontSize: 16,
    color: Colors.petrolio.textSecondary,
    fontVariant: ['tabular-nums'],
    width: 32,
    letterSpacing: 0.4,
  },
  rankPodium: { color: Colors.petrolio.accentGold },
  rowName: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: Colors.petrolio.ivoryWhite,
    letterSpacing: 0.2,
  },
  rowScore: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.petrolio.ivoryWhite,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.3,
  },
  eyebrow: {
    fontSize: 10,
    letterSpacing: 2,
    fontWeight: '600',
    color: Colors.petrolio.textSecondary,
    opacity: 0.75,
    marginBottom: 8,
  },
});
