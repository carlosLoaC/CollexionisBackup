import { Fonts, withAlpha } from '@/constants/globals';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { getProfileLocalFirst, getMyProfileLocalFirst } from '@/utils/profile-local-first';
import { localFirst } from '@/utils/local-first-cache';
import {
  type PublicMeetingPlaceModel,
  profileApi,
  tradingApi,
  type TradingTransactionModel,
  type TransactionGuideStepKey,
  type TransactionGuideThreadModel,
} from '@collexionis/lib';
import { ContentTransition } from '@/components/ui/ContentTransition';
import { TabScreen } from '@/components/ui/TabScreen';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type ActiveConversation = {
  id: string;
  status: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
  createdAt?: string;
  viewerPerspective: 'sender' | 'receiver' | 'unknown';
  counterpartId: string;
  viewerConfirmed: boolean;
  counterpartConfirmed: boolean;
};

type CounterpartProfile = {
  displayName?: string;
  username?: string;
};

type GuideAction = {
  label: string;
  stepKey: TransactionGuideStepKey;
  value: string;
  payload?: Record<string, unknown>;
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
    const trimmed = value.trim();
    if (trimmed) return trimmed;
  }
  return undefined;
}

function extractCounterpartNameFromTransaction(tx: TradingTransactionModel, perspective: 'sender' | 'receiver' | 'unknown'): string | undefined {
  const anyTx = tx as any;
  const offer = anyTx?.offer || {};
  const isSender = perspective === 'sender';
  const fromProfile = offer?.fromProfile;
  const toProfile = offer?.toProfile;
  const counterpartyFromOffer = isSender ? toProfile : fromProfile;
  const initiatorActor = anyTx?.initiatorActor;
  const counterpartyActor = anyTx?.counterpartyActor;

  return firstText(
    counterpartyFromOffer?.displayName,
    counterpartyFromOffer?.username,
    counterpartyFromOffer?.fullName,
    counterpartyFromOffer?.name,
    counterpartyFromOffer?.actor?.nickname,
    isSender ? counterpartyActor?.displayName : initiatorActor?.displayName,
    isSender ? counterpartyActor?.username : initiatorActor?.username,
    isSender ? counterpartyActor?.nickname : initiatorActor?.nickname,
    anyTx?.counterpartyDisplayName,
    anyTx?.initiatorDisplayName,
  );
}

function formatConvDate(dateStr?: string): string {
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

function toDateInput(daysAhead: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function formatDayLabel(daysAhead: number): string {
  if (daysAhead === 1) return 'Manana';
  if (daysAhead === 2) return 'Pasado manana';
  const d = new Date();
  d.setDate(d.getDate() + daysAhead);
  return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'short' });
}

function formatValue(stepKey: TransactionGuideStepKey, value: string): string {
  if (stepKey === 'MEETING_DATE') {
    try {
      const d = new Date(`${value}T00:00:00`);
      if (!Number.isNaN(d.getTime())) return d.toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' });
    } catch {
      // fall through
    }
  }
  const lower = value.toLowerCase();
  const map: Record<string, string> = {
    presencial: 'Presencial',
    envio: 'Envio a domicilio',
    voy_en_camino: 'Voy en camino',
    ya_en_lugar: 'Ya estoy en el lugar',
    surgio_problema_reagendar: 'Necesito reagendar',
    entrega_confirmada: 'Entrega realizada',
    confirmado: 'Confirmado',
  };
  return map[lower] ?? value;
}

const STEP_LABELS: Record<TransactionGuideStepKey, string> = {
  DELIVERY_MODE: 'Modo de entrega',
  MEETING_ZONE: 'Zona de encuentro',
  MEETING_PLACE: 'Lugar de encuentro',
  MEETING_DATE: 'Fecha',
  MEETING_TIME: 'Franja horaria',
  DAY_STATUS: 'Estado del dia',
  DELIVERY_CONFIRMATION: 'Confirmacion de entrega',
};

const STEP_PROMPTS: Record<TransactionGuideStepKey, string> = {
  DELIVERY_MODE: 'chat.stepPrompts.deliveryMode',
  MEETING_ZONE: 'chat.stepPrompts.meetingZone',
  MEETING_PLACE: 'chat.stepPrompts.meetingPlace',
  MEETING_DATE: 'chat.stepPrompts.meetingDate',
  MEETING_TIME: 'chat.stepPrompts.meetingTime',
  DAY_STATUS: 'chat.stepPrompts.dayStatus',
  DELIVERY_CONFIRMATION: 'chat.stepPrompts.deliveryConfirmation',
};

const AVATAR_COLORS = ['#C0392B', '#8E44AD', '#2980B9', '#27AE60', '#D35400', '#16A085'];

function avatarColor(id: string): string {
  let hash = 0;
  for (let i = 0; i < id.length; i++) hash = ((hash * 31) + id.charCodeAt(i)) >>> 0;
  return AVATAR_COLORS[hash % AVATAR_COLORS.length];
}

const TIME_SLOTS: GuideAction[] = [
  { label: 'Manana: 9:00 - 11:00', stepKey: 'MEETING_TIME', value: '9:00-11:00' },
  { label: 'Manana: 11:00 - 13:00', stepKey: 'MEETING_TIME', value: '11:00-13:00' },
  { label: 'Mediodia: 13:00 - 15:00', stepKey: 'MEETING_TIME', value: '13:00-15:00' },
  { label: 'Tarde: 15:00 - 17:00', stepKey: 'MEETING_TIME', value: '15:00-17:00' },
  { label: 'Tarde: 17:00 - 19:00', stepKey: 'MEETING_TIME', value: '17:00-19:00' },
  { label: 'Noche: 19:00 - 21:00', stepKey: 'MEETING_TIME', value: '19:00-21:00' },
];

function getActionsForStep(step: TransactionGuideStepKey, places: PublicMeetingPlaceModel[]): GuideAction[] {
  if (step === 'DELIVERY_MODE') {
    return [
      { label: 'Presencial', stepKey: 'DELIVERY_MODE', value: 'PRESENCIAL' },
      { label: 'Envio a domicilio', stepKey: 'DELIVERY_MODE', value: 'ENVIO' },
    ];
  }

  if (step === 'MEETING_ZONE') {
    const fromPlaces = places
      .map((p) => String(p.zone || '').trim())
      .filter(Boolean)
      .filter((z, i, arr) => arr.indexOf(z) === i);
    const allZones = [...new Set([...fromPlaces, 'CENTRO', 'NORTE', 'SUR', 'ESTE', 'OESTE'])];
    return allZones.map((zone) => ({
      label: zone.charAt(0).toUpperCase() + zone.slice(1).toLowerCase(),
      stepKey: 'MEETING_ZONE' as TransactionGuideStepKey,
      value: zone,
    }));
  }

  if (step === 'MEETING_PLACE') {
    if (places.length > 0) {
      return places.map((p) => ({
        label: `${p.name}${p.address ? ` - ${p.address}` : ''}`,
        stepKey: 'MEETING_PLACE' as TransactionGuideStepKey,
        value: p.name,
        payload: { meetingPlaceId: p.id },
      }));
    }
    return [{ label: 'Punto acordado entre ambas partes', stepKey: 'MEETING_PLACE', value: 'PUNTO_ACORDADO' }];
  }

  if (step === 'MEETING_DATE') {
    return Array.from({ length: 7 }, (_, i) => i + 1).map((days) => ({
      label: formatDayLabel(days),
      stepKey: 'MEETING_DATE' as TransactionGuideStepKey,
      value: toDateInput(days),
    }));
  }

  if (step === 'MEETING_TIME') return TIME_SLOTS;

  if (step === 'DAY_STATUS') {
    return [
      { label: 'Voy en camino', stepKey: 'DAY_STATUS', value: 'VOY_EN_CAMINO' },
      { label: 'Ya estoy en el lugar', stepKey: 'DAY_STATUS', value: 'YA_EN_LUGAR' },
      { label: 'Necesito reagendar', stepKey: 'DAY_STATUS', value: 'SURGIO_PROBLEMA_REAGENDAR' },
      { label: 'Entrega realizada', stepKey: 'DAY_STATUS', value: 'ENTREGA_CONFIRMADA' },
    ];
  }

  return [{ label: 'Confirmar entrega', stepKey: 'DELIVERY_CONFIRMATION', value: 'CONFIRMADO' }];
}

export default function ChatThreadScreen() {
  const palette = useThemePalette();
  const { t } = useI18n();
  const router = useRouter();
  const { contentTopInset, menuHeight, screenHeight } = useTabLayer();
  const globalTopInset = getGlobalTabPreContentInset(contentTopInset, screenHeight);
  const params = useLocalSearchParams<{ transactionId?: string }>();
  const transactionId = String(params.transactionId || '').trim();

  const { actorId, authUserId, user } = useAuth();
  const tradingUserId = actorId || authUserId || user?.id || null;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [conversation, setConversation] = useState<ActiveConversation | null>(null);
  const [guide, setGuide] = useState<TransactionGuideThreadModel | undefined>(undefined);
  const [guideLoading, setGuideLoading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [meetingPlaces, setMeetingPlaces] = useState<PublicMeetingPlaceModel[]>([]);
  const [counterpartProfile, setCounterpartProfile] = useState<CounterpartProfile | undefined>(undefined);
  const [viewerProfile, setViewerProfile] = useState<CounterpartProfile | undefined>(undefined);

  const loadConversation = useCallback(async () => {
    if (!transactionId || !tradingUserId) {
      setLoading(false);
      return;
    }

    try {
      setLoading(true);
      setError(null);

      const [transactions, places] = await Promise.all([
        localFirst<any[]>({
          key: `@trading/myTransactions:${tradingUserId}`,
          fetcher: () => tradingApi.getMyTransactionsModel(tradingUserId) as Promise<any[]>,
          staleMs: 5 * 60_000,
        }).catch(() => []),
        localFirst<any[]>({
          key: `@trading/guideMeetingPlaces`,
          fetcher: () => tradingApi.listGuideMeetingPlacesModel() as Promise<any[]>,
          staleMs: 24 * 60 * 60_000,
        }).catch(() => []),
      ]);
      const tx = transactions.find((item: any) => String(item?.id || '') === transactionId);

      if (!tx) {
        setConversation(null);
        setError('No se encontro la conversacion.');
        return;
      }

      const perspective = String((tx as any)?.viewerPerspective || '').toLowerCase() as 'sender' | 'receiver' | 'unknown';
      const initiator = String((tx as any)?.initiatorUserId || '');
      const counterparty = String((tx as any)?.counterpartyUserId || '');
      const counterpartId = perspective === 'sender' ? counterparty : initiator;
      const viewerIsInitiator = perspective === 'sender';

      setConversation({
        id: transactionId,
        status: asStatus((tx as any)?.status),
        createdAt: (tx as any)?.createdAt,
        viewerPerspective: perspective === 'sender' || perspective === 'receiver' ? perspective : 'unknown',
        counterpartId,
        viewerConfirmed: viewerIsInitiator
          ? Boolean((tx as any)?.initiatorConfirmedAt)
          : Boolean((tx as any)?.counterpartyConfirmedAt),
        counterpartConfirmed: viewerIsInitiator
          ? Boolean((tx as any)?.counterpartyConfirmedAt)
          : Boolean((tx as any)?.initiatorConfirmedAt),
      });

      const hintedName = extractCounterpartNameFromTransaction(tx, perspective);
      setCounterpartProfile((prev) => ({
        displayName: hintedName || prev?.displayName,
        username: prev?.username,
      }));

      setMeetingPlaces(Array.isArray(places) ? places : []);

      const profile = await getProfileLocalFirst(counterpartId).catch(() => null);
      if (profile) {
        setCounterpartProfile({
          displayName: firstText(profile.displayName, profile.actor?.nickname, hintedName),
          username: firstText(profile.username),
        });
      }
      const me = await getMyProfileLocalFirst(tradingUserId || '').catch(() => null);
      if (me) {
        setViewerProfile({
          displayName: firstText((me as any).displayName, (me as any).actor?.nickname),
          username: firstText((me as any).username),
        });
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : t('transactions.errors.load'));
    } finally {
      setLoading(false);
    }
  }, [t, tradingUserId, transactionId]);

  const loadGuide = useCallback(async () => {
    if (!transactionId) return;
    try {
      setGuideLoading(true);
      const nextGuide = await localFirst<any>({
        key: `@trading/transactionGuide:${transactionId}`,
        fetcher: () => tradingApi.getTransactionGuideModel(transactionId),
        staleMs: 10 * 60_000,
      });
      setGuide(nextGuide);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible cargar la guia.');
    } finally {
      setGuideLoading(false);
    }
  }, [transactionId]);

  useEffect(() => {
    void loadConversation();
    void loadGuide();
  }, [loadConversation, loadGuide]);

  const counterpartName = counterpartProfile?.displayName || counterpartProfile?.username || 'Participante';
  const counterpartInitial = counterpartName.charAt(0).toUpperCase();
  const bgAvatar = avatarColor(conversation?.counterpartId || 'fallback');
  const convDate = formatConvDate(conversation?.createdAt);
  const currentStep = (guide?.currentStep || 'DELIVERY_MODE') as TransactionGuideStepKey;
  const actions = useMemo(() => getActionsForStep(currentStep, meetingPlaces), [currentStep, meetingPlaces]);
  const isDisputed = conversation?.status === 'DISPUTED';
  const messages = (Array.isArray(guide?.messages) ? guide?.messages : [])
    .filter((m) => m.kind === 'USER_SELECTION');
  const viewerName = viewerProfile?.displayName || viewerProfile?.username || user?.email?.split?.('@')[0] || 'Tú';
  const viewerInitial = viewerName.charAt(0).toUpperCase();
  const shouldShowLoadingShell = Boolean(loading || guideLoading);

  const formatGuideMessage = useCallback((stepKey: TransactionGuideStepKey, value: string) => {
    const lower = value.toLowerCase();
    const naturalMap: Record<string, string> = {
      presencial: 'chat.messages.presencial',
      envio: 'chat.messages.envio',
      voy_en_camino: 'chat.messages.voyEnCamino',
      ya_en_lugar: 'chat.messages.yaEnLugar',
      surgio_problema_reagendar: 'chat.messages.reagendar',
      entrega_confirmada: 'chat.messages.entregaConfirmada',
      confirmado: 'chat.messages.confirmado',
      punto_acordado: 'chat.messages.puntoAcordado',
    };
    const key = naturalMap[lower];
    if (key) return t(key as any);
    return formatValue(stepKey, value);
  }, [t]);

  const answerGuide = useCallback(async (action: GuideAction) => {
    if (!transactionId) return;
    setBusy(true);
    setError(null);
    try {
      const updated = await tradingApi.answerTransactionGuideModel(transactionId, {
        stepKey: action.stepKey,
        value: action.value,
        payload: action.payload,
      });
      setGuide(updated);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No fue posible actualizar la guia.');
    } finally {
      setBusy(false);
    }
  }, [transactionId]);

  const confirmClosure = useCallback(async () => {
    if (!transactionId) return;
    setBusy(true);
    setError(null);
    try {
      await tradingApi.confirmTransaction(transactionId, tradingUserId || undefined);
      emitInventoryRefresh('items');
      emitInventoryRefresh('collections');
      emitInventoryRefresh('wishlist');
      await Promise.all([loadConversation(), loadGuide()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : t('transactions.errors.confirm'));
    } finally {
      setBusy(false);
    }
  }, [loadConversation, loadGuide, t, tradingUserId, transactionId]);

  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          <View style={[styles.layer2, { paddingTop: globalTopInset }]}>
            <View style={[styles.header, { borderBottomColor: withAlpha(palette.uiListBorder, 0.25) }]}>
              <Pressable onPress={() => router.back()} style={styles.backBtn} hitSlop={8}>
                <Text style={[styles.backBtnText, { color: palette.collectorAccent }]}>‹</Text>
              </Pressable>
              <View style={[styles.avatarCircle, { backgroundColor: bgAvatar }]}>
                <Text style={styles.avatarInitial}>{counterpartInitial}</Text>
              </View>
              <View style={styles.headerInfo}>
                <Text
                  style={[styles.headerName, { color: palette.collectorTextHeading, fontFamily: Fonts.serifSemiBold || undefined }]}
                  numberOfLines={1}
                >
                  {counterpartName}
                </Text>
                <Text style={[styles.headerMeta, { color: palette.collectorTextMeta }]} numberOfLines={1}>
                  {isDisputed ? t('chat.disputed') : t('chat.conversation')}{convDate ? ` - ${convDate}` : ''}
                </Text>
              </View>
            </View>

            {error ? (
              <View style={styles.errorBox}>
                <ThemedText style={{ color: palette.collectorDanger, fontSize: 13 }}>{error}</ThemedText>
              </View>
            ) : null}

            <ContentTransition loading={shouldShowLoadingShell} label={t('chat.loading')}>
              <ScrollView
              style={styles.scroll}
              contentContainerStyle={[styles.scrollContent, { paddingBottom: menuHeight + 24 }]}
              showsVerticalScrollIndicator={false}
              >
              <>
                    {messages.length > 0 ? (
                      <View style={styles.messagesSection}>
                        {messages.map((msg) => {
                          const isViewer = msg.actorId === tradingUserId || msg.actorId === actorId;
                          const senderBg = isViewer ? palette.collectorAccent : bgAvatar;
                          const senderInitial = isViewer ? viewerInitial : counterpartInitial;
                          const msgText = formatGuideMessage(msg.stepKey, msg.selectedValue || msg.stepKey);

                          return (
                            <View key={msg.id} style={[styles.messageRow, isViewer ? styles.messageRight : styles.messageLeft]}>
                              {!isViewer ? (
                                <View style={[styles.msgAvatar, { backgroundColor: senderBg }]}>
                                  <Text style={styles.msgAvatarText}>{senderInitial}</Text>
                                </View>
                              ) : null}

                              <View
                                style={[
                                  styles.bubble,
                                  {
                                    backgroundColor: isViewer
                                      ? withAlpha(palette.collectorAccent, 0.15)
                                      : withAlpha(palette.uiListHover, 0.55),
                                    borderColor: isViewer
                                      ? withAlpha(palette.collectorAccent, 0.32)
                                      : withAlpha(palette.uiListBorder, 0.4),
                                  },
                                ]}
                              >
                                <Text style={[styles.bubbleText, { color: palette.collectorTextHeading }]}>{msgText}</Text>
                              </View>

                              {isViewer ? (
                                <View style={[styles.msgAvatar, { backgroundColor: senderBg }]}>
                                  <Text style={styles.msgAvatarText}>{senderInitial}</Text>
                                </View>
                              ) : null}
                            </View>
                          );
                        })}
                      </View>
                    ) : null}

                    {guide && (guide.deliveryMode || guide.meetingPlaceText || guide.meetingDate || guide.meetingTimeSlot) ? (
                      <View style={styles.summarySection}>
                        <Text style={[styles.sectionLabel, { color: palette.collectorAccent, fontFamily: Fonts.serifSemiBold || undefined }]}>
                          {t('chat.agreement')}
                        </Text>
                        {guide.deliveryMode ? (
                          <View style={styles.summaryRow}>
                            <Text style={[styles.summaryKey, { color: palette.collectorTextMeta }]}>Entrega</Text>
                            <Text style={[styles.summaryVal, { color: palette.collectorTextHeading }]}>
                              {guide.deliveryMode === 'PRESENCIAL' ? 'Presencial' : 'Envio'}
                            </Text>
                          </View>
                        ) : null}
                        {guide.meetingZone ? (
                          <View style={styles.summaryRow}>
                            <Text style={[styles.summaryKey, { color: palette.collectorTextMeta }]}>Zona</Text>
                            <Text style={[styles.summaryVal, { color: palette.collectorTextHeading }]}>{guide.meetingZone}</Text>
                          </View>
                        ) : null}
                        {guide.meetingPlaceText ? (
                          <View style={styles.summaryRow}>
                            <Text style={[styles.summaryKey, { color: palette.collectorTextMeta }]}>Lugar</Text>
                            <Text style={[styles.summaryVal, { color: palette.collectorTextHeading }]}>{guide.meetingPlaceText}</Text>
                          </View>
                        ) : null}
                        {guide.meetingDate ? (
                          <View style={styles.summaryRow}>
                            <Text style={[styles.summaryKey, { color: palette.collectorTextMeta }]}>Fecha</Text>
                            <Text style={[styles.summaryVal, { color: palette.collectorTextHeading }]}>{formatValue('MEETING_DATE', guide.meetingDate)}</Text>
                          </View>
                        ) : null}
                        {guide.meetingTimeSlot ? (
                          <View style={styles.summaryRow}>
                            <Text style={[styles.summaryKey, { color: palette.collectorTextMeta }]}>Franja</Text>
                            <Text style={[styles.summaryVal, { color: palette.collectorTextHeading }]}>{guide.meetingTimeSlot}</Text>
                          </View>
                        ) : null}
                      </View>
                    ) : null}

                    <View style={styles.stepSection}>
                      <View style={styles.systemMsgRow}>
                        <View style={[styles.systemBubble, { backgroundColor: withAlpha(palette.uiListHover, 0.4), borderColor: withAlpha(palette.uiListBorder, 0.3) }]}>
                          <Text style={[styles.systemBubbleText, { color: palette.collectorTextMeta }]}>
                            {t((STEP_PROMPTS[currentStep] || STEP_LABELS[currentStep] || currentStep) as any)}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.actionsWrap}>
                        {actions.map((action) => (
                          <Pressable
                            key={`${transactionId}:${action.stepKey}:${action.value}`}
                            disabled={busy}
                            onPress={() => void answerGuide(action)}
                            style={({ pressed }) => [
                              styles.actionChip,
                              {
                                borderColor: withAlpha(palette.collectorAccent, 0.4),
                                backgroundColor: withAlpha(palette.collectorAccent, pressed || busy ? 0.22 : 0.09),
                              },
                            ]}
                          >
                            <Text style={[styles.actionChipText, { color: palette.collectorAccent }]}>
                              {busy ? '...' : action.label}
                            </Text>
                          </Pressable>
                        ))}
                      </View>
                    </View>

                    <View style={[styles.confirmSection, { borderTopColor: withAlpha(palette.uiListBorder, 0.2) }]}>
                      <Text style={[styles.sectionLabel, { color: palette.collectorTextMeta }]}>{t('chat.closureConfirm')}</Text>

                      <View style={styles.confirmParties}>
                        <View style={styles.confirmParty}>
                          <Text
                            style={[
                              styles.confirmCheck,
                              {
                                color: conversation?.viewerConfirmed
                                  ? palette.collectorSuccess
                                  : withAlpha(palette.collectorTextMeta, 0.5),
                              },
                            ]}
                          >
                            {conversation?.viewerConfirmed ? '✓' : '○'}
                          </Text>
                          <Text style={[styles.confirmName, { color: palette.collectorTextHeading }]}>Tu</Text>
                        </View>

                        <View style={[styles.confirmSep, { backgroundColor: withAlpha(palette.uiListBorder, 0.3) }]} />

                        <View style={styles.confirmParty}>
                          <Text
                            style={[
                              styles.confirmCheck,
                              {
                                color: conversation?.counterpartConfirmed
                                  ? palette.collectorSuccess
                                  : withAlpha(palette.collectorTextMeta, 0.5),
                              },
                            ]}
                          >
                            {conversation?.counterpartConfirmed ? '✓' : '○'}
                          </Text>
                          <Text style={[styles.confirmName, { color: palette.collectorTextHeading }]} numberOfLines={1}>
                            {counterpartName}
                          </Text>
                        </View>
                      </View>

                      {!conversation?.viewerConfirmed ? (
                        <Pressable
                          onPress={() => void confirmClosure()}
                          disabled={busy}
                          style={({ pressed }) => [
                            styles.confirmBtn,
                            {
                              backgroundColor: withAlpha(palette.collectorSuccess, pressed || busy ? 0.28 : 0.14),
                              borderColor: withAlpha(palette.collectorSuccess, 0.45),
                            },
                          ]}
                        >
                          <Text style={[styles.confirmBtnText, { color: palette.collectorSuccess }]}>
                            {busy ? t('chat.loading') : t('chat.received')}
                          </Text>
                        </Pressable>
                      ) : (
                        <View style={[styles.waitingBox, { backgroundColor: withAlpha(palette.collectorAccent, 0.07) }]}>
                          <Text style={[styles.waitingText, { color: palette.collectorTextMeta }]}>
                            {conversation?.counterpartConfirmed
                              ? t('chat.bothConfirmed')
                              : `${t('chat.waitingFor')} ${counterpartName}`}
                          </Text>
                        </View>
                      )}
                    </View>
                </>
                </ScrollView>
              </ContentTransition>
          </View>
        </SafeAreaView>
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  safeArea: {
    flex: 1,
  },
  layer2: {
    flex: 1,
  },
  centerWrap: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 40,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  backBtn: {
    width: 36,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: {
    fontSize: 30,
    lineHeight: 32,
    marginTop: -2,
    fontWeight: '300',
  },
  avatarCircle: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarInitial: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  headerInfo: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  headerName: {
    fontSize: 18,
    fontWeight: '600',
  },
  headerMeta: {
    fontSize: 12,
  },
  errorBox: {
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingBottom: 40,
  },
  messagesSection: {
    paddingHorizontal: 16,
    paddingTop: 16,
    gap: 10,
  },
  messageRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
  },
  messageLeft: {
    justifyContent: 'flex-start',
  },
  messageRight: {
    justifyContent: 'flex-end',
  },
  msgAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  msgAvatarText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  bubble: {
    maxWidth: '72%',
    paddingVertical: 10,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: 1,
    gap: 2,
  },
  bubbleText: {
    fontSize: 14,
    lineHeight: 20,
  },
  systemMsgRow: {
    alignItems: 'center',
    paddingVertical: 8,
  },
  systemBubble: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    maxWidth: '85%',
  },
  systemBubbleText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },
  summarySection: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'baseline',
  },
  summaryKey: {
    fontSize: 12,
    width: 52,
    flexShrink: 0,
  },
  summaryVal: {
    fontSize: 14,
    flex: 1,
  },
  stepSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
    gap: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  actionsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  actionChip: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 20,
    borderWidth: 1,
  },
  actionChipText: {
    fontSize: 13,
    fontWeight: '500',
  },
  confirmSection: {
    paddingHorizontal: 16,
    paddingTop: 20,
    marginTop: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 12,
  },
  confirmParties: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  confirmParty: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flex: 1,
  },
  confirmCheck: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
  },
  confirmName: {
    fontSize: 13,
    flex: 1,
  },
  confirmSep: {
    width: 1,
    height: 28,
  },
  confirmBtn: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  waitingBox: {
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  waitingText: {
    fontSize: 13,
    textAlign: 'center',
  },
});
