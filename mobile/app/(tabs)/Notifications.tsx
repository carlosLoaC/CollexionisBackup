import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { resolveNotificationNavigation } from '@/utils/notification-navigation';
import { emitNotificationsRefresh, subscribeNotificationsRefresh } from '@/utils/notifications-refresh-events';
import { GovernanceNotification, notificationsApi } from '@collexionis/lib';
import { localFirst, clearLocalSnapshot } from '@/utils/local-first-cache';
import { NotificationsList } from '@/components/features/Notifications.list';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useFocusEffect, useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Dimensions, Easing, StyleSheet, View } from 'react-native';
import { Swipeable } from 'react-native-gesture-handler';

const ROW_EXIT_DISTANCE = Math.max(220, Math.round(Dimensions.get('window').width * 1.2));

function mergeUniqueById(items: GovernanceNotification[]): GovernanceNotification[] {
  const map = new Map<string, GovernanceNotification>();
  for (const item of items) {
    if (!item?.id) continue;
    map.set(item.id, item);
  }
  return Array.from(map.values());
}

export default function NotificationsScreen() {
  const palette = useThemePalette();
  const responsive = useCollectorResponsive();
  const router = useRouter();
  const { t } = useI18n();
  const { actorId, user } = useAuth();
  const resolvedActorId = actorId || user?.actorId || null;

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [rows, setRows] = useState<GovernanceNotification[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const swipeRowsRef = useRef<Record<string, Swipeable | null>>({});
  const loadSequenceRef = useRef(0);
  const slideAnimationsRef = useRef<Record<string, Animated.Value>>({});
  const isMountedRef = useRef(true);

  // Unmount guard: every async setState path must check this before applying state.
  // The loadSequenceRef already handles race conditions between concurrent loads;
  // this ref handles the case where the component unmounts mid-request.
  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const getSlideAnim = useCallback((id: string) => {
    if (!slideAnimationsRef.current[id]) {
      slideAnimationsRef.current[id] = new Animated.Value(0);
    }
    return slideAnimationsRef.current[id];
  }, []);

  const animateDismissRow = useCallback((id: string) => {
    const slide = getSlideAnim(id);
    return new Promise<void>((resolve) => {
      Animated.timing(slide, {
        toValue: 1,
        duration: 230,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start(() => resolve());
    });
  }, [getSlideAnim]);

  const resetDismissRow = useCallback((id: string, immediate = false) => {
    const slide = getSlideAnim(id);
    if (immediate) {
      slide.setValue(0);
      return;
    }
    setTimeout(() => {
      slide.setValue(0);
    }, 220);
  }, [getSlideAnim]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    const loadId = ++loadSequenceRef.current;

    if (!resolvedActorId) {
      if (loadId === loadSequenceRef.current && isMountedRef.current) {
        setError(t('notifications.error.noActor'));
        setLoading(false);
        setRefreshing(false);
      }
      return;
    }

    try {
      if (mode === 'initial') setLoading(true);
      else setRefreshing(true);
      setError(null);

      const response = await localFirst<any>({
        key: `@notifications/page1:${user?.id || 'anon'}`,
        fetcher: () => notificationsApi.listMyNotifications({ page: 1, limit: 50 }),
        staleMs: 2 * 60_000,
        force: mode === 'refresh',
      });
      const nextRows = mergeUniqueById(
        Array.isArray((response as any)?.data)
          ? (response as any).data
          : Array.isArray((response as any)?.items)
            ? (response as any).items
            : Array.isArray((response as any)?.Items)
              ? (response as any).Items
              : [],
        );

      if (loadId === loadSequenceRef.current && isMountedRef.current) {
        setRows(nextRows);
      }
    } catch (e) {
      if (loadId === loadSequenceRef.current && isMountedRef.current) {
        setError(e instanceof Error ? e.message : t('notifications.error.loadFailed'));
      }
    } finally {
      if (loadId === loadSequenceRef.current && isMountedRef.current) {
        if (mode === 'initial') setLoading(false);
        setRefreshing(false);
      }
    }
  }, [resolvedActorId, t]);

  useFocusEffect(
    useCallback(() => {
      if (!resolvedActorId) return undefined;
      void load('initial');
      return subscribeNotificationsRefresh(() => {
        void load('refresh');
      });
    }, [load, resolvedActorId]),
  );

  const orderedRows = useMemo(() => {
    const unread = rows.filter((entry) => entry.status === 'UNREAD');
    const opened = rows.filter((entry) => entry.status !== 'UNREAD');

    const sortByRecency = (a: GovernanceNotification, b: GovernanceNotification) => {
      const dateA = new Date(a.readAt || a.createdAt || 0).getTime();
      const dateB = new Date(b.readAt || b.createdAt || 0).getTime();
      return dateB - dateA;
    };

    return [...unread.sort(sortByRecency), ...opened.sort(sortByRecency)];
  }, [rows]);

  // GC for per-row refs/animations: any id that left the list is purged so
  // sessions with many incoming/dismissed notifications cannot leak memory.
  useEffect(() => {
    const liveIds = new Set(rows.map((r) => r.id));
    for (const key of Object.keys(slideAnimationsRef.current)) {
      if (!liveIds.has(key)) delete slideAnimationsRef.current[key];
    }
    for (const key of Object.keys(swipeRowsRef.current)) {
      if (!liveIds.has(key)) delete swipeRowsRef.current[key];
    }
  }, [rows]);

  const markAsRead = useCallback(
    async (entry: GovernanceNotification): Promise<boolean> => {
      if (entry.status !== 'UNREAD') return true;

      const readAt = new Date().toISOString();
      setRows((prev) =>
        prev.map((item) =>
          item.id === entry.id
            ? { ...item, status: 'READ', readAt }
            : item,
        ),
      );

      try {
        await notificationsApi.markNotificationRead(entry.id);
        await clearLocalSnapshot(`@notifications/page1:${user?.id || 'anon'}`).catch(() => {});
        emitNotificationsRefresh();
        return true;
      } catch (e) {
        setRows((prev) =>
          prev.map((item) =>
            item.id === entry.id
              ? { ...item, status: 'UNREAD', readAt: undefined }
              : item,
          ),
        );
        setError(e instanceof Error ? e.message : t('notifications.error.markReadFailed'));
        return false;
      }
    },
    [t],
  );

  const openNotification = useCallback(
    async (entry: GovernanceNotification) => {
      try {
        setBusyId(entry.id);
        const marked = await markAsRead(entry);
        if (!marked) return;

        const target = resolveNotificationNavigation(entry);
        if (target.params) {
          router.push({ pathname: target.pathname, params: target.params } as never);
          return;
        }

        router.push(target.pathname as never);
      } catch (e) {
        setError(e instanceof Error ? e.message : t('notifications.error.openFailed'));
      } finally {
        setBusyId(null);
      }
    },
    [markAsRead, router],
  );

  const handleSwipeMarkRead = useCallback(
    (entry: GovernanceNotification) => {
      if (busyId) return;

      void (async () => {
        setBusyId(entry.id);
        await animateDismissRow(entry.id);
        const marked = await markAsRead(entry);
        // On success, item is now reordered in READ section; reset for future renders.
        // On failure, row was restored by markAsRead rollback, so reset immediately.
        resetDismissRow(entry.id, !marked);
        setBusyId(null);
      })();
    },
    [busyId, animateDismissRow, markAsRead, resetDismissRow],
  );

  const renderLeftAction = useCallback((entry: GovernanceNotification, progress: Animated.AnimatedInterpolation<number>, dragX: Animated.AnimatedInterpolation<number>) => {
    if (entry.status !== 'UNREAD') return <View style={styles.swipeActionSpacer} />;

    const reveal = dragX.interpolate({
      inputRange: [0, 26, 120],
      outputRange: [0, 0.45, 1],
      extrapolate: 'clamp',
    });
    const revealScaleX = dragX.interpolate({
      inputRange: [0, 28, 120],
      outputRange: [0.82, 0.92, 1],
      extrapolate: 'clamp',
    });
    const labelOpacity = progress.interpolate({
      inputRange: [0, 0.35, 1],
      outputRange: [0, 0.65, 1],
      extrapolate: 'clamp',
    });

    return (
      <Animated.View
        style={[
          styles.swipeAction,
          {
            borderColor: `${palette.accentGold}66`,
            marginLeft: Math.max(12, responsive.gutter),
            opacity: reveal,
            transform: [{ scaleX: revealScaleX }],
          },
        ]}
      >
        <Animated.View style={[StyleSheet.absoluteFillObject, { opacity: reveal }]}>
          <LinearGradient
            colors={[`${palette.accentGold}00`, `${palette.accentGold}1A`, `${palette.accentGold}42`]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFillObject}
          />
        </Animated.View>
        <Animated.View style={{ opacity: labelOpacity }}>
          <ThemedText style={[styles.swipeActionText, { color: palette.accentGold }]}>{t('notifications.swipe.markRead')}</ThemedText>
        </Animated.View>
      </Animated.View>
    );
  }, [palette.accentGold, responsive.gutter, t]);

  return (
    <ApiDataTab
      title="menu.items.Notifications"
      loading={loading}
      refreshing={refreshing}
      error={error}
      onRefresh={() => void load('refresh')}
      header={{
        chips: [
          {
            key: 'unread',
            icon: 'notifications',
            label: t('notifications.chip.unread'),
            value: orderedRows.filter((e) => e.status === 'UNREAD').length,
            tone: 'info',
          },
        ],
      }}
      contentContainerStyle={{
        paddingHorizontal: Math.max(12, responsive.gutter),
        gap: Math.max(8, responsive.gap),
        paddingBottom: Math.max(20, responsive.gutter + 8),
      }}
    >
      {orderedRows.map((entry) => (
          entry.status === 'UNREAD' ? (
            <Animated.View
              key={entry.id}
              style={{
                opacity: getSlideAnim(entry.id).interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.08],
                  extrapolate: 'clamp',
                }),
                overflow: 'hidden',
                transform: [
                  {
                    translateX: getSlideAnim(entry.id).interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, ROW_EXIT_DISTANCE],
                      extrapolate: 'clamp',
                    }),
                  },
                ],
              }}
            >
              <Swipeable
                ref={(ref) => {
                  swipeRowsRef.current[entry.id] = ref;
                }}
                enabled={busyId !== entry.id}
                renderLeftActions={(progress, dragX) => renderLeftAction(entry, progress as Animated.AnimatedInterpolation<number>, dragX as Animated.AnimatedInterpolation<number>)}
                leftThreshold={18}
                overshootLeft={false}
                friction={1.02}
                onSwipeableWillOpen={(direction) => {
                  if (direction === 'left') {
                    handleSwipeMarkRead(entry);
                  }
                }}
              >
                <NotificationsList
                  entry={entry}
                  busy={busyId === entry.id}
                  onPress={(item) => void openNotification(item)}
                />
              </Swipeable>
            </Animated.View>
          ) : (
            <View key={entry.id}>
              <NotificationsList
                entry={entry}
                busy={busyId === entry.id}
                onPress={(item) => void openNotification(item)}
              />
            </View>
          )
        ))}
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  swipeAction: {
    alignSelf: 'stretch',
    justifyContent: 'center',
    borderWidth: 1,
    borderRadius: 14,
    overflow: 'hidden',
    marginVertical: 0,
    paddingHorizontal: 14,
    minWidth: 0,
  },
  swipeActionSpacer: {
    width: 1,
  },
  swipeActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
});
