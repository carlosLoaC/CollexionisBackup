import { getFeatureDensity, getFeatureListMetrics } from '@/components/features/feature-layout';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { Fonts, withAlpha } from '@/constants/globals';
import {
    profileApi,
    tradingApi,
  type TradingTransactionModel,
    type TransactionGuideStepKey,
  type TransactionGuideThreadModel,
} from '@collexionis/lib';
import { getProfileLocalFirst } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useRouter } from 'expo-router';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

type ActiveConversation = {
  id: string;
  status: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
  createdAt?: string;
  viewerPerspective: 'sender' | 'receiver' | 'unknown';
  counterpartId: string;
  counterpartHintName?: string;
};

type CounterpartProfile = {
  displayName?: string;
  username?: string;
};

function asStatus(value: string | undefined): ActiveConversation['status'] {
  const status = String(value || '').toUpperCase();
  if (status === 'DISPUTED') return 'DISPUTED';
  if (status === 'COMPLETED') return 'COMPLETED';
  if (status === 'CANCELLED') return 'CANCELLED';
  return 'PENDING_CONFIRMATION';
}

function firstText(...values: unknown[]): string | undefined {
  for (const value of values) {
    if (typeof value !== 'string') continue;
    const normalized = value.trim();
    if (normalized) return normalized;
  }
  return undefined;
}

function extractCounterpartHintName(tx: TradingTransactionModel, perspective: 'sender' | 'receiver' | 'unknown'): string | undefined {
  const anyTx = tx as any;
  const offer = anyTx?.offer || {};
  const isSender = perspective === 'sender';
  const counterpartyFromOffer = isSender ? offer?.toProfile : offer?.fromProfile;

  return firstText(
    counterpartyFromOffer?.displayName,
    counterpartyFromOffer?.username,
    counterpartyFromOffer?.fullName,
    counterpartyFromOffer?.name,
    counterpartyFromOffer?.actor?.nickname,
    anyTx?.counterpartyDisplayName,
    anyTx?.initiatorDisplayName,
  );
}

function resolveCounterpartDisplay(
  profile: CounterpartProfile | undefined,
  hintName?: string,
): { name: string; initial: string } {
  const name = profile?.displayName || profile?.username || hintName || 'Participante';
  return { name, initial: name.charAt(0).toUpperCase() };
}

function formatDateTime(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return '';
  const now = new Date();
  const diffDays = Math.floor((now.getTime() - d.getTime()) / 86_400_000);
  if (diffDays === 0) return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  if (diffDays === 1) return 'Ayer';
  if (diffDays < 7) return d.toLocaleDateString('es-ES', { weekday: 'short' });
  return d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' });
}

function formatValue(stepKey: TransactionGuideStepKey, value: string): string {
  if (stepKey === 'MEETING_DATE') {
    try {
      const d = new Date(`${value}T00:00:00`);
      if (!Number.isNaN(d.getTime())) {
        return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
      }
    } catch {
      // fall through
    }
  }

  const lower = value.toLowerCase();
  const map: Record<string, string> = {
    presencial: 'Presencial',
    envio: 'Envío a domicilio',
    voy_en_camino: 'Voy en camino',
    ya_en_lugar: 'Ya estoy en el lugar',
    surgio_problema_reagendar: 'Necesito reagendar',
    entrega_confirmada: 'Entrega realizada',
    confirmado: 'Entrega confirmada',
  };
  return map[lower] ?? value;
}

const STEP_LABELS: Record<TransactionGuideStepKey, string> = {
  DELIVERY_MODE: 'Modo de entrega',
  MEETING_ZONE: 'Zona de encuentro',
  MEETING_PLACE: 'Lugar de encuentro',
  MEETING_DATE: 'Fecha',
  MEETING_TIME: 'Franja horaria',
  DAY_STATUS: 'Estado del día',
  DELIVERY_CONFIRMATION: 'Confirmación de entrega',
};

function getPreview(guide: TransactionGuideThreadModel | undefined, row: ActiveConversation): string {
  const messages = (Array.isArray(guide?.messages) ? guide.messages : [])
    .filter((m) => m.kind === 'USER_SELECTION');

  const latest = messages[messages.length - 1];
  if (latest) {
    const label = STEP_LABELS[latest.stepKey] || latest.stepKey;
    const value = formatValue(latest.stepKey, latest.selectedValue || latest.stepKey);
    return `${label}: ${value}`;
  }

  if (row.status === 'DISPUTED') return 'Disputa activa';
  if (row.viewerPerspective === 'sender') return 'Tú envías';
  if (row.viewerPerspective === 'receiver') return 'Tú recibes';
  return 'Conversación activa';
}

const AVATAR_COLORS = ['#C0392B', '#8E44AD', '#2980B9', '#27AE60', '#D35400', '#16A085'];

function avatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = ((hash * 31) + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

export default function ConversationsScreen() {
  const palette = useThemePalette();
  const { width: screenWidth } = useWindowDimensions();
  const density = getFeatureDensity(screenWidth);
  const metrics = getFeatureListMetrics(screenWidth, density);
  const responsive = useCollectorResponsive();
  const { t } = useI18n();
  const router = useRouter();
  const { actorId, authUserId, user } = useAuth();
  const tradingUserId = actorId || authUserId || user?.id || null;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<ActiveConversation[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED'>('ALL');
  const [counterpartProfiles, setCounterpartProfiles] = useState<Record<string, CounterpartProfile>>({});
  const [guidesByTransactionId, setGuidesByTransactionId] = useState<Record<string, TransactionGuideThreadModel | undefined>>({});

  const fetchProfileRef = useRef<Set<string>>(new Set());
  const fetchGuideRef = useRef<Set<string>>(new Set());

  const fetchCounterpartProfile = useCallback(async (userId: string) => {
    if (!userId || fetchProfileRef.current.has(userId)) return;
    fetchProfileRef.current.add(userId);

    try {
      const profile = await getProfileLocalFirst(userId);
      if (!profile) return;
      setCounterpartProfiles((prev) => ({
        ...prev,
        [userId]: {
          displayName: profile.displayName || profile.actor?.nickname || undefined,
          username: profile.username || undefined,
        },
      }));
    } catch {
      // Leave fallback display if profile endpoint is not reachable.
    }
  }, []);

  const fetchGuidePreview = useCallback(async (transactionId: string) => {
    if (!transactionId || fetchGuideRef.current.has(transactionId)) return;
    fetchGuideRef.current.add(transactionId);

    try {
      const guide = await localFirst<any>({
        key: `@trading/transactionGuide:${transactionId}`,
        fetcher: () => tradingApi.getTransactionGuideModel(transactionId),
        staleMs: 10 * 60_000,
      });
      setGuidesByTransactionId((prev) => ({ ...prev, [transactionId]: guide }));
    } catch {
      setGuidesByTransactionId((prev) => ({ ...prev, [transactionId]: undefined }));
    }
  }, []);

  const load = useCallback(async (mode: 'initial' | 'refresh') => {
    if (!tradingUserId) {
      setLoading(false);
      return;
    }

    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);

      const allRaw = await localFirst<any[]>({
        key: `@trading/myTransactions:${tradingUserId}`,
        fetcher: () => tradingApi.getMyTransactionsModel(tradingUserId) as Promise<any[]>,
        staleMs: 5 * 60_000,
        force: mode === 'refresh',
      }).catch(() => []);

      const allActive = allRaw
        .map((tx) => {
          const txId = String((tx as any)?.id || '');
          if (!txId) return null;

          const initiator = String((tx as any)?.initiatorUserId || '');
          const counterparty = String((tx as any)?.counterpartyUserId || '');
          const perspective = String((tx as any)?.viewerPerspective || '').toLowerCase() as
            | 'sender'
            | 'receiver'
            | 'unknown';
          const counterpartId = perspective === 'sender' ? counterparty : initiator;

          return {
            id: txId,
            status: asStatus((tx as any)?.status),
            createdAt: (tx as any)?.createdAt,
            viewerPerspective: perspective === 'sender' || perspective === 'receiver' ? perspective : 'unknown',
            counterpartId,
            counterpartHintName: extractCounterpartHintName(tx, perspective),
          } as ActiveConversation;
        })
        .filter((e): e is ActiveConversation => Boolean(e))
        .filter((e) => e.status === 'PENDING_CONFIRMATION' || e.status === 'DISPUTED')
        .sort((a, b) => {
          const aT = a.createdAt ? new Date(a.createdAt).getTime() : 0;
          const bT = b.createdAt ? new Date(b.createdAt).getTime() : 0;
          return bT - aT;
        });

      const seen = new Set<string>();
      const deduped = allActive.filter((conv) => {
        if (seen.has(conv.counterpartId)) return false;
        seen.add(conv.counterpartId);
        return true;
      });

      setRows(deduped);
      deduped.forEach((conv) => {
        void fetchCounterpartProfile(conv.counterpartId);
        void fetchGuidePreview(conv.id);
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : t('transactions.errors.load'));
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [fetchCounterpartProfile, fetchGuidePreview, t, tradingUserId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  const rowsWithPreview = useMemo(() => rows.map((row) => {
    const guide = guidesByTransactionId[row.id];
    const messages = (Array.isArray(guide?.messages) ? guide.messages : [])
      .filter((m) => m.kind === 'USER_SELECTION');
    const latest = messages[messages.length - 1];

    return {
      row,
      preview: getPreview(guide, row),
      previewDate: formatDateTime(latest?.createdAt || row.createdAt),
    };
  }), [guidesByTransactionId, rows]);

  const counts = useMemo(() => ({
    pending: rows.filter((r) => r.status === 'PENDING_CONFIRMATION').length,
    disputed: rows.filter((r) => r.status === 'DISPUTED').length,
    completed: rows.filter((r) => r.status === 'COMPLETED' || r.status === 'CANCELLED').length,
  }), [rows]);

  const filteredRowsWithPreview = useMemo(() => {
    if (statusFilter === 'ALL') return rowsWithPreview;
    if (statusFilter === 'COMPLETED') {
      return rowsWithPreview.filter((r) => r.row.status === 'COMPLETED' || r.row.status === 'CANCELLED');
    }
    return rowsWithPreview.filter((r) => r.row.status === statusFilter);
  }, [rowsWithPreview, statusFilter]);

  const conversationsFilterChips = useMemo(
    () => [
      {
        key: 'all',
        icon: 'list' as const,
        label: 'Todas',
        value: rows.length,
        tone: (statusFilter === 'ALL' ? 'cta' : 'info') as 'cta' | 'info',
        onPress: () => setStatusFilter('ALL'),
      },
      {
        key: 'pending',
        icon: 'time' as const,
        label: 'Pendientes',
        value: counts.pending,
        tone: (statusFilter === 'PENDING_CONFIRMATION' ? 'cta' : 'warn') as 'cta' | 'warn',
        onPress: () => setStatusFilter('PENDING_CONFIRMATION'),
      },
      {
        key: 'disputed',
        icon: 'alert-circle' as const,
        label: 'Disputas',
        value: counts.disputed,
        tone: (statusFilter === 'DISPUTED' ? 'cta' : 'warn') as 'cta' | 'warn',
        onPress: () => setStatusFilter('DISPUTED'),
      },
      {
        key: 'completed',
        icon: 'checkmark-done' as const,
        label: 'Cerradas',
        value: counts.completed,
        tone: (statusFilter === 'COMPLETED' ? 'cta' : 'success') as 'cta' | 'success',
        onPress: () => setStatusFilter('COMPLETED'),
      },
    ],
    [counts.completed, counts.disputed, counts.pending, rows.length, statusFilter],
  );

  return (
    <ApiDataTab
      title="menu.items.Conversations"
      loading={loading}
      refreshing={refreshing}
      error={error}
      onRefresh={() => void load('refresh')}
      header={{ chips: conversationsFilterChips }}
      contentContainerStyle={{ paddingBottom: Math.max(20, responsive.gutter + 8) }}
    >
      {filteredRowsWithPreview.map(({ row, preview, previewDate }) => {
        const profile = counterpartProfiles[row.counterpartId];
        const { name: counterpartName, initial: counterpartInitial } = resolveCounterpartDisplay(profile, row.counterpartHintName);
        const bgAvatar = avatarColor(row.counterpartId);

        return (
          <Pressable
            key={row.id}
            onPress={() => {
              router.push({
                pathname: '/(tabs)/[transactionId]',
                params: {
                  transactionId: row.id,
                  counterpartId: row.counterpartId,
                  counterpartName,
                },
              });
            }}
            style={({ pressed }) => [
              styles.row,
              {
                borderColor: withAlpha(palette.uiListBorder, 0.9),
                backgroundColor: withAlpha(palette.uiListBg, 0.88),
                shadowColor: palette.collectorShadow,
                opacity: pressed ? 0.84 : 1,
              },
            ]}
          >
            <LinearGradient
              colors={[withAlpha(palette.uiCardGlow, 0.12), 'transparent']}
              start={{ x: 0.2, y: 0 }}
              end={{ x: 0.8, y: 1 }}
              style={[StyleSheet.absoluteFillObject, { borderRadius: 16 }]}
              pointerEvents="none"
            />
            <View style={[styles.avatarCircle, { backgroundColor: bgAvatar }]}>
              <Text style={styles.avatarInitial}>{counterpartInitial}</Text>
            </View>

            <View style={styles.infoCol}>
              <View style={styles.topRow}>
                <Text
                  style={[
                    styles.name,
                    {
                      color: palette.collectorTextHeading,
                      fontFamily: Fonts.serifSemiBold || undefined,
                      fontSize: metrics.titleSize,
                    },
                  ]}
                  numberOfLines={1}
                >
                  {counterpartName}
                </Text>
                {previewDate ? (
                  <Text style={[styles.time, { color: palette.collectorTextMeta, fontSize: metrics.metaSize }]}>{previewDate}</Text>
                ) : null}
              </View>
              <Text
                style={[styles.preview, { color: palette.collectorTextMeta, fontSize: metrics.metaSize }]}
                numberOfLines={1}
              >
                {preview}
              </Text>
            </View>
          </Pressable>
        );
      })}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 12,
    borderRadius: 16,
    borderWidth: 1,
    marginBottom: 8,
    overflow: 'hidden',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 16,
    elevation: 4,
  },
  avatarCircle: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarInitial: {
    fontSize: 19,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  infoCol: {
    flex: 1,
    minWidth: 0,
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  name: {
    flex: 1,
    fontWeight: '600',
  },
  time: {
    flexShrink: 0,
  },
  preview: {
    flex: 1,
  },
});
