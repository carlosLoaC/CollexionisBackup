import { useTabLayer } from '@/contexts/TabLayerContext';
import { Role } from '@collexionis/lib';
import { withAlpha } from '@/constants/globals';
import { getMenuItemsForRole, groupMenuItemsInRows } from '@/constants/menuConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { usePathname, useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Ionicons } from '@expo/vector-icons';
import { tradingApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { MOTION } from '../../common/motion';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Animated, Easing, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import MaskedView from '@react-native-masked-view/masked-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LinearGradient } from './AppLinearGradient';
import { emitTabPress } from '@/utils/tab-press-events';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function resolveSnapTarget(currentProgress: number, velocityY: number): number {
  if (velocityY <= -0.15) return 1;
  if (velocityY >= 0.15) return 0;
  return currentProgress >= 0.5 ? 1 : 0;
}

const SHORT_MENU_LABEL_FALLBACK: Record<string, string> = {
  Wishlist: 'Deseos',
  Notifications: 'Avisos',
  Transactions: 'Movs',
  Reputation: 'Fama',
  Settings: 'Ajustes',
  Votations: 'Votos',
  Explorar: 'Explorar',
  Trades: 'Tratos',
  MyShowcase: 'Vitrina',
};

export function AppTabMenu() {
  const palette = useThemePalette();
  const { user } = useAuth();
  const { t } = useI18n();
  const { unreadCount } = useNotifications();
  const router = useRouter();
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const {
    menuProgressValue,
    menuVisualHeightValue,
    setMenuCollapsedVisualHeight,
    setMenuExpandProgress,
    setMenuExtraHeight,
    setMenuVisualHeight,
    menuHidden,
  } = useTabLayer();
  const [expanded, setExpanded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const [pendingChatCount, setPendingChatCount] = useState(0);
  const dragStartProgressRef = useRef(0);
  const liveProgressRef = useRef(0);
  const snapProgressRef = useRef<(toValue: number) => void>(() => {});
  const [baseRowMeasuredHeight, setBaseRowMeasuredHeight] = useState(56);
  const homeGlow = useRef(new Animated.Value(0)).current;
  const homeShimmer = useRef(new Animated.Value(-1)).current;

  const tradingUserId = user?.actorId || user?.authUserId || user?.id || null;

  const refreshPendingChatCount = useCallback(async () => {
    if (!tradingUserId) {
      setPendingChatCount(0);
      return;
    }

    try {
      const rows = await localFirst<any[]>({
        key: `@trading/myTransactions:${tradingUserId}`,
        fetcher: () => tradingApi.getMyTransactionsModel(tradingUserId) as Promise<any[]>,
        staleMs: 5 * 60_000,
      }).catch(() => []);
      const nextCount = Array.isArray(rows)
        ? rows.filter((tx: any) => {
            const status = String(tx?.status || '').toUpperCase();
            return status === 'PENDING_CONFIRMATION' || status === 'DISPUTED';
          }).length
        : 0;
      setPendingChatCount(nextCount);
    } catch {
      setPendingChatCount(0);
    }
  }, [tradingUserId]);

  const role = user?.role ?? Role.COLLECTOR;
  const activeTab = useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    return parts[parts.length - 1] || 'Home';
  }, [pathname]);
  const [optimisticActiveTab, setOptimisticActiveTab] = useState(activeTab);

  useEffect(() => {
    setOptimisticActiveTab(activeTab);
  }, [activeTab]);

  const allItems = useMemo(() => getMenuItemsForRole(role), [role]);
  const rows = useMemo(() => groupMenuItemsInRows(allItems), [allItems]);
  const firstRow = (rows[0] ?? []).filter((item) => Boolean(item?.key));
  const extraRows = rows
    .slice(1)
    .map((row) => row.filter((item) => Boolean(item?.key)))
    .filter((row) => row.length > 0);
  const hasExtraRows = extraRows.length > 0;

  const sizeScale = clamp(width / 390, 0.9, 1.18);
  const activeTint = palette.accentGold;
  const inactiveTint = palette.ivoryWhite;
  const shimmerIntensity = MOTION.SHIMMER_INTENSITY;
  const rowHeight = Math.round(clamp(60 * sizeScale, 54, 68));
  const extraGap = Math.round(clamp(4 * sizeScale, 2, 8));
  const rowHorizontalPadding = Math.round(clamp(10 * sizeScale, 8, 14));
  const itemVerticalPadding = Math.round(clamp(5 * sizeScale, 4, 8));
  const itemGap = Math.round(clamp(3 * sizeScale, 2, 5));
  const notificationWrapSize = Math.round(clamp(24 * sizeScale, 22, 30));
  const notificationBadgeMin = Math.round(clamp(18 * sizeScale, 14, 22));
  const notificationBadgeHeight = Math.round(clamp(18 * sizeScale, 14, 22));
  const notificationBadgeOffsetTop = Math.round(clamp(-5 * sizeScale, -7, -3));
  const notificationBadgeOffsetRight = Math.round(clamp(-8 * sizeScale, -10, -4));
  const notificationBadgeTextSize = Math.round(clamp(9 * sizeScale, 8, 11));
  const extraHeight = extraRows.length * rowHeight + Math.max(0, extraRows.length - 1) * extraGap;
  const expandDistance = Math.max(rowHeight + 16, extraHeight || rowHeight + 16);

  const homeIconSize = Math.round(clamp(26 * sizeScale, 24, 32));
  const menuIconSize = Math.round(clamp(18 * sizeScale, 16, 22));
  const menuLabelSize = clamp(10.6 * sizeScale, 9.6, 12.2);
  const collapsedVisibleHeight = baseRowMeasuredHeight + Math.max(Math.round(clamp(6 * sizeScale, 4, 10)), insets.bottom);

  useEffect(() => {
    const animation = Animated.loop(
      Animated.sequence([
        Animated.timing(homeGlow, { toValue: 1, duration: 900, useNativeDriver: false }),
        Animated.timing(homeGlow, { toValue: 0, duration: 2400, useNativeDriver: false }),
      ])
    );
    animation.start();
    return () => animation.stop();
  }, [homeGlow]);

  useEffect(() => {
    const animation = Animated.loop(Animated.sequence([
      Animated.delay(2100),
      Animated.timing(homeShimmer, {
        toValue: 2,
        duration: 1180,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver: true,
      }),
      Animated.timing(homeShimmer, {
        toValue: -1,
        duration: 0,
        useNativeDriver: true,
      }),
      Animated.delay(1500),
    ]));
    animation.start();
    return () => {
      animation.stop();
      homeShimmer.setValue(-1);
    };
  }, [homeShimmer]);

  useEffect(() => {
    if (!tradingUserId) {
      setPendingChatCount(0);
      return;
    }

    void refreshPendingChatCount();

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        void refreshPendingChatCount();
      }
    }, 120000);

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshPendingChatCount();
      }
    });

    return () => {
      clearInterval(intervalId);
      subscription.remove();
    };
  }, [refreshPendingChatCount, tradingUserId]);

  const resolveMenuLabel = useCallback((key: string, fallbackLabel: string) => {
    const translated = t(`menu.items.${key}`);
    if (translated && translated !== `menu.items.${key}`) return translated;
    if (SHORT_MENU_LABEL_FALLBACK[key]) return SHORT_MENU_LABEL_FALLBACK[key];
    return fallbackLabel;
  }, [t]);

  useEffect(() => {
    const listenerId = menuProgressValue.addListener(({ value }) => {
      const progress = clamp(value, 0, 1);
      liveProgressRef.current = progress;
      const liveSafeHeight = collapsedVisibleHeight + extraHeight * progress;
      menuVisualHeightValue.setValue(liveSafeHeight);
    });

    return () => {
      menuProgressValue.removeListener(listenerId);
    };
  }, [collapsedVisibleHeight, extraHeight, menuProgressValue, menuVisualHeightValue]);

  useEffect(() => {
    setMenuCollapsedVisualHeight(collapsedVisibleHeight);
  }, [collapsedVisibleHeight, setMenuCollapsedVisualHeight]);

  useEffect(() => {
    setMenuExtraHeight(extraHeight);
  }, [extraHeight, setMenuExtraHeight]);

  useEffect(() => {
    const restingProgress = expanded ? 1 : 0;
    setMenuExpandProgress(restingProgress);
    const restingHeight = collapsedVisibleHeight + extraHeight * restingProgress;
    setMenuVisualHeight(restingHeight);
    menuVisualHeightValue.setValue(restingHeight);
  }, [collapsedVisibleHeight, expanded, extraHeight, menuVisualHeightValue, setMenuExpandProgress, setMenuVisualHeight]);

  const snapProgress = useCallback((toValue: number) => {
    const clamped = clamp(toValue, 0, 1);
    Animated.spring(menuProgressValue, {
      toValue: clamped,
      damping: 24,
      stiffness: 280,
      mass: 0.82,
      overshootClamping: true,
      useNativeDriver: false,
    }).start(({ finished }) => {
      const finalProgress = finished ? clamped : liveProgressRef.current >= 0.5 ? 1 : 0;
      menuProgressValue.setValue(finalProgress);
      liveProgressRef.current = finalProgress;
      setExpanded(finalProgress >= 0.5);
      setMenuExpandProgress(finalProgress);
      const finalSafeHeight = collapsedVisibleHeight + extraHeight * finalProgress;
      menuVisualHeightValue.setValue(finalSafeHeight);
      setMenuVisualHeight(finalSafeHeight);
    });
  }, [collapsedVisibleHeight, extraHeight, menuProgressValue, menuVisualHeightValue, setMenuExpandProgress, setMenuVisualHeight]);

  const handleTabPress = useCallback((tabKey: string) => {
    setOptimisticActiveTab(tabKey);
    emitTabPress(tabKey);
    router.navigate(`/(tabs)/${tabKey}` as never);
    snapProgress(0);
  }, [router, snapProgress]);

  // Keep a ref always pointing to the latest snapProgress so panResponder
  // (which is memoized) never calls a stale closure.
  useEffect(() => {
    snapProgressRef.current = snapProgress;
  }, [snapProgress]);

  const renderMenuIcon = (item: { key: string; iconName?: string }, tint: string, focused: boolean) => {
    if (item.key === 'Home') {
      const resolvedHomeSize = focused ? Math.round(homeIconSize * 1.08) : homeIconSize;
      const shimmerMid = focused
        ? withAlpha('#FFFFFF', Math.min(0.95, 0.62 * shimmerIntensity))
        : withAlpha(activeTint, Math.min(0.95, 0.92 * shimmerIntensity));
      const shimmerSoft = focused
        ? withAlpha('#FFFFFF', Math.min(0.9, 0.28 * shimmerIntensity))
        : withAlpha(activeTint, Math.min(0.9, 0.36 * shimmerIntensity));
      return (
        <View style={{ width: resolvedHomeSize, height: resolvedHomeSize }}>
          <Image
            source={require('../../assets/images/logo-cx.transparent.png')}
            resizeMode="contain"
            style={{
              width: resolvedHomeSize,
              height: resolvedHomeSize,
              tintColor: tint,
              opacity: 1,
            }}
          />
          <MaskedView
            pointerEvents="none"
            style={StyleSheet.absoluteFillObject}
            maskElement={
              <Image
                source={require('../../assets/images/logo-cx.transparent.png')}
                resizeMode="contain"
                style={{ width: resolvedHomeSize, height: resolvedHomeSize }}
              />
            }
          >
            <Animated.View
              style={[
                StyleSheet.absoluteFillObject,
                {
                  transform: [{
                    translateX: homeShimmer.interpolate({
                      inputRange: [-1, 2],
                      outputRange: [-resolvedHomeSize, resolvedHomeSize * 2],
                    }),
                  }],
                },
              ]}
            >
              <LinearGradient
                colors={[
                  'transparent',
                  shimmerSoft,
                  shimmerMid,
                  shimmerSoft,
                  'transparent',
                ]}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={{ width: Math.round(resolvedHomeSize * 0.7), height: resolvedHomeSize }}
              />
            </Animated.View>
          </MaskedView>
        </View>
      );
    }

    const resolvedSize = focused ? Math.round(menuIconSize * 1.09) : menuIconSize;
    const outlinedIconMap: Record<string, string> = {
      Library: 'library-outline',
      CollectionItems: 'albums-outline',
      Wishlist: 'heart-outline',
      Search: 'search-outline',
      PublicShowcase: 'storefront-outline',
      Wiki: 'book-outline',
      Clans: 'people-outline',
      Explorar: 'compass-outline',
      Notifications: 'notifications-outline',
      Votations: 'podium-outline',
      Wallet: 'wallet-outline',
      Offers: 'checkmark-done-outline',
      Profile: 'person-outline',
      Conversations: 'chatbubbles-outline',
      Reputation: 'star-outline',
      Items: 'cube-outline',
      MyShowcase: 'grid-outline',
      Dashboard: 'stats-chart-outline',
      Trades: 'swap-horizontal-outline',
      Transactions: 'receipt-outline',
      Settings: 'settings-outline',
      Products: 'pricetag-outline',
      Orders: 'receipt-outline',
      Promotions: 'megaphone-outline',
    };
    const resolvedIcon = (outlinedIconMap[item.key] || item.iconName || 'apps-outline') as any;

    if (item.key === 'Notifications') {
      return (
        <View style={[styles.notificationIconWrap, { width: notificationWrapSize, height: notificationWrapSize }]}>
          <Ionicons name={resolvedIcon} size={resolvedSize} color={tint} />
          {unreadCount > 0 ? (
            <View
              style={[
                styles.notificationBadge,
                {
                  backgroundColor: withAlpha(palette.destructive, 0.14),
                  borderColor: palette.destructive,
                  borderWidth: StyleSheet.hairlineWidth,
                  top: notificationBadgeOffsetTop,
                  right: notificationBadgeOffsetRight,
                  minWidth: notificationBadgeMin,
                  height: notificationBadgeHeight,
                },
              ]}
            >
              <Text style={[styles.notificationBadgeText, { fontSize: notificationBadgeTextSize, color: palette.destructive }]}>{unreadCount > 99 ? '99+' : String(unreadCount)}</Text>
            </View>
          ) : null}
        </View>
      );
    }

    if (item.key === 'Conversations') {
      return (
        <View style={[styles.notificationIconWrap, { width: notificationWrapSize, height: notificationWrapSize }]}>
          <Ionicons name={resolvedIcon} size={resolvedSize} color={tint} />
          {pendingChatCount > 0 ? (
            <View
              style={[
                styles.notificationBadge,
                {
                  backgroundColor: withAlpha(palette.accentGold, 0.14),
                  borderColor: palette.accentGold,
                  borderWidth: StyleSheet.hairlineWidth,
                  top: notificationBadgeOffsetTop,
                  right: notificationBadgeOffsetRight,
                  minWidth: notificationBadgeMin,
                  height: notificationBadgeHeight,
                },
              ]}
            >
              <Text style={[styles.notificationBadgeText, { fontSize: notificationBadgeTextSize, color: palette.accentGold }]}>{pendingChatCount > 99 ? '99+' : String(pendingChatCount)}</Text>
            </View>
          ) : null}
        </View>
      );
    }

    return <Ionicons name={resolvedIcon} size={resolvedSize} color={tint} />;
  };

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gestureState) => {
          if (!hasExtraRows) return false;
          const verticalIntent = Math.abs(gestureState.dy) > Math.abs(gestureState.dx);
          return verticalIntent && Math.abs(gestureState.dy) > 4;
        },
        onPanResponderGrant: () => {
          if (!hasExtraRows) return;
          setIsDragging(true);
          menuProgressValue.stopAnimation((value: number) => {
            const current = clamp(value, 0, 1);
            dragStartProgressRef.current = current;
            liveProgressRef.current = current;
          });
        },
        onPanResponderMove: (_, gestureState) => {
          if (!hasExtraRows) return;
          const rawProgress = dragStartProgressRef.current - gestureState.dy / Math.max(1, expandDistance);
          const nextProgress = clamp(rawProgress, 0, 1);
          liveProgressRef.current = nextProgress;
          menuProgressValue.setValue(nextProgress);
        },
        onPanResponderRelease: (_, gestureState) => {
          if (!hasExtraRows) return;
          setIsDragging(false);
          const target = resolveSnapTarget(liveProgressRef.current, gestureState.vy);
          snapProgressRef.current(target);
        },
        onPanResponderTerminate: () => {
          if (!hasExtraRows) return;
          setIsDragging(false);
          const target = resolveSnapTarget(liveProgressRef.current, 0);
          snapProgressRef.current(target);
        },
      }),
    // menuProgressValue is a stable ref — included for exhaustive-deps compliance only.
    // resolveSnapTarget is a pure module-level function, no deps needed.
    // snapProgressRef.current is accessed via ref to avoid stale closure.
    [expandDistance, hasExtraRows, menuProgressValue]
  );

  const animatedPanelHeight = useMemo(
    () => menuProgressValue.interpolate({
      inputRange: [0, 1],
      outputRange: [0, extraHeight],
      extrapolate: 'clamp',
    }),
    [menuProgressValue, extraHeight]
  );
  const labelTranslate = useMemo(
    () => menuProgressValue.interpolate({
      inputRange: [0, 1],
      outputRange: [-2, 0],
      extrapolate: 'clamp',
    }),
    [menuProgressValue]
  );

  // When a fullscreen overlay (e.g., the Vitrina negotiation sheet) takes
  // over the screen, we drop the tab menu out of the visual stack. This is
  // the explicit "no two menus at the same time" guarantee: the overlay
  // owns the bottom of the screen until it closes.
  if (menuHidden) return null;

  return (
    <View
      style={[
        styles.wrapper,
        {
          height: collapsedVisibleHeight + extraHeight,
          paddingBottom: Math.max(Math.round(clamp(6 * sizeScale, 4, 10)), insets.bottom),
        },
      ]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.menuStack,
          {
            marginHorizontal: Math.round(clamp(10 * sizeScale, 8, 14)),
          },
        ]}
      >
      <View
        style={[styles.row, styles.baseRow, { minHeight: rowHeight, paddingHorizontal: rowHorizontalPadding }]}
        onLayout={(event) => {
          const nextHeight = Math.max(1, Math.round(event.nativeEvent.layout.height));
          if (nextHeight !== baseRowMeasuredHeight) {
            setBaseRowMeasuredHeight(nextHeight);
          }
        }}
        {...(hasExtraRows ? panResponder.panHandlers : undefined)}
      >
        {firstRow.map((item) => {
          const focused = item.key === optimisticActiveTab;
          const tint = focused ? activeTint : inactiveTint;
          const isHome = item.key === 'Home';
          const resolvedLabel = isHome ? '' : resolveMenuLabel(item.key, item.label);
          const iconFrameStyle = isHome
            ? [
                styles.homeIconFrame,
                {
                  backgroundColor: 'transparent',
                  borderColor: withAlpha(activeTint, focused ? 0.9 : 0.56),
                  shadowColor: activeTint,
                },
              ]
            : [
                styles.iconFrame,
                {
                  backgroundColor: focused ? withAlpha(activeTint, 0.10) : 'transparent',
                  borderColor: focused ? withAlpha(activeTint, 0.44) : withAlpha(palette.ivoryWhite, 0.10),
                },
              ];

          return (
            <Pressable
              key={item.key}
              onPress={() => handleTabPress(item.key)}
              style={[styles.item, isHome ? styles.homeItem : null, { paddingVertical: itemVerticalPadding, gap: itemGap }]}
            >
              {isHome ? (
                <Animated.View
                  style={[
                    iconFrameStyle,
                    {
                      shadowOpacity: homeGlow.interpolate({
                        inputRange: [0, 1],
                        outputRange: [0.12, 0.42],
                      }),
                      transform: [{
                        scale: homeGlow.interpolate({
                          inputRange: [0, 1],
                          outputRange: [1, 1.03],
                        }),
                      }],
                    },
                  ]}
                >
                  {renderMenuIcon(item, tint, focused)}
                </Animated.View>
              ) : (
                <View style={iconFrameStyle}>
                  {renderMenuIcon(item, tint, focused)}
                </View>
              )}
              {!isHome ? (
                <Animated.View
                  style={[
                    styles.labelWrap,
                    { transform: [{ translateY: labelTranslate }] },
                  ]}
                >
                  <Text
                    style={[styles.label, { color: tint, fontSize: menuLabelSize, fontWeight: focused ? '700' : '600', lineHeight: Math.round(menuLabelSize * 1.15) }]}
                    numberOfLines={1}
                    ellipsizeMode="clip"
                  >
                    {resolvedLabel}
                  </Text>
                </Animated.View>
              ) : null}
            </Pressable>
          );
        })}
      </View>

      {hasExtraRows ? (
        <Animated.View
          style={[styles.expandedPanel, { height: animatedPanelHeight }]}
          pointerEvents={expanded || isDragging ? 'auto' : 'none'}
        >
          {extraRows.map((row, rowIndex) => {
            const rowOpacity = menuProgressValue.interpolate({
              inputRange: [0, 0.08, 1],
              outputRange: [0, 0.32, 1],
              extrapolate: 'clamp',
            });
            const rowTranslateY = menuProgressValue.interpolate({
              inputRange: [0, 1],
              outputRange: [6, 0],
              extrapolate: 'clamp',
            });

            return (
              <Animated.View
                key={`extra-${rowIndex}`}
                style={[
                  styles.row,
                  {
                    paddingHorizontal: rowHorizontalPadding,
                    minHeight: rowHeight,
                    opacity: rowOpacity,
                    transform: [{ translateY: rowTranslateY }],
                  },
                ]}
              >
              {row.map((item) => {
                const focused = item.key === optimisticActiveTab;
                const tint = focused ? activeTint : inactiveTint;
                const isHome = item.key === 'Home';
                const resolvedLabel = isHome ? '' : resolveMenuLabel(item.key, item.label);
                const iconFrameStyle = isHome
                  ? [
                      styles.homeIconFrame,
                      {
                        backgroundColor: 'transparent',
                        borderColor: withAlpha(activeTint, focused ? 0.9 : 0.56),
                      },
                    ]
                  : [
                      styles.iconFrame,
                      {
                        backgroundColor: focused ? withAlpha(activeTint, 0.10) : 'transparent',
                        borderColor: focused ? withAlpha(activeTint, 0.44) : withAlpha(palette.ivoryWhite, 0.10),
                      },
                    ];

                return (
                  <Pressable
                    key={item.key}
                    onPress={() => handleTabPress(item.key)}
                    style={[styles.item, isHome ? styles.homeItem : null, { paddingVertical: itemVerticalPadding, gap: itemGap }]}
                  >
                    {isHome ? (
                      <Animated.View
                        style={[
                          iconFrameStyle,
                          {
                            shadowOpacity: homeGlow.interpolate({
                              inputRange: [0, 1],
                              outputRange: [0.12, 0.42],
                            }),
                          },
                        ]}
                      >
                        {renderMenuIcon(item, tint, focused)}
                      </Animated.View>
                    ) : (
                      <View style={iconFrameStyle}>
                        {renderMenuIcon(item, tint, focused)}
                      </View>
                    )}
                    {!isHome ? (
                      <View style={styles.labelWrap}>
                        <Text
                          style={[styles.label, { color: tint, fontSize: menuLabelSize, fontWeight: focused ? '700' : '600', lineHeight: Math.round(menuLabelSize * 1.15) }]}
                          numberOfLines={1}
                          ellipsizeMode="clip"
                        >
                          {resolvedLabel}
                        </Text>
                      </View>
                    ) : null}
                  </Pressable>
                );
              })}
              </Animated.View>
            );
          })}
        </Animated.View>
      ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'transparent',
    justifyContent: 'flex-end',
    zIndex: 40,
    overflow: 'hidden',
  },
  menuStack: {
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  expandedPanel: {
    marginTop: 0,
    gap: 4,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    backgroundColor: 'transparent',
  },
  baseRow: {
    minHeight: 56,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'flex-start',
    gap: 6,
    paddingVertical: 8,
    minWidth: 0,
  },
  homeItem: {
    transform: [{ translateY: -1 }],
  },
  iconFrame: {
    width: 32,
    height: 32,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
  },
  homeIconFrame: {
    width: 48,
    height: 48,
    borderRadius: 999,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 10,
    overflow: 'visible',
  },
  label: {
    fontWeight: '600',
    letterSpacing: 0.1,
    textAlign: 'center',
  },
  labelWrap: {
    minHeight: 16,
    justifyContent: 'center',
    alignItems: 'center',
    width: '100%',
    paddingHorizontal: 2,
  },
  notificationIconWrap: {
    position: 'relative',
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBadge: {
    position: 'absolute',
    top: -5,
    right: -8,
    borderRadius: 999,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationBadgeText: {
    fontSize: 9,
    fontWeight: '700',
    fontVariant: ['tabular-nums'],
  },
});
