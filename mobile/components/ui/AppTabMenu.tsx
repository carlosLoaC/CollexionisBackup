import { useTabLayer } from '@/contexts/TabLayerContext';
import { Role } from '@collexionis/lib';
import { MaterialIcons } from '@expo/vector-icons';
import { getMenuItemsForRole, groupMenuItemsInRows } from '@/constants/menuConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useNotifications } from '@/contexts/NotificationsContext';
import { usePathname, useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Image, PanResponder, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function resolveSnapTarget(currentProgress: number, velocityY: number): number {
  if (velocityY <= -0.15) return 1;
  if (velocityY >= 0.15) return 0;
  return currentProgress >= 0.5 ? 1 : 0;
}

function resolveMaterialIconName(key: string): keyof typeof MaterialIcons.glyphMap {
  const map: Record<string, keyof typeof MaterialIcons.glyphMap> = {
    Home: 'home',
    Search: 'search',
    Discover: 'explore',
    Notifications: 'notifications',
    Suggest: 'edit-note',
    Wiki: 'menu-book',
    Votations: 'how-to-vote',
    Wishlist: 'favorite-border',
    MyCollections: 'collections-bookmark',
    MyItems: 'inventory-2',
    MyShowcase: 'grid-view',
    PublicShowcase: 'storefront',
    Preferences: 'tune',
    Settings: 'settings',
    Profile: 'person-outline',
    Clans: 'groups',
    Transactions: 'receipt-long',
    Conversations: 'forum',
    Offers: 'local-offer',
    Dashboard: 'dashboard',
    Items: 'inventory-2',
    Reputation: 'workspace-premium',
    Trades: 'swap-horiz',
    CommerceProfile: 'store',
    Products: 'category',
    Orders: 'shopping-bag',
    Analytics: 'insights',
    Customers: 'groups',
    Promotions: 'campaign',
    CompanyProfile: 'business',
    Employees: 'badge',
    Licenses: 'vpn-key',
    Metrics: 'query-stats',
    CommunityInsights: 'analytics',
    Releases: 'rocket-launch',
    Reports: 'description',
    Validations: 'verified',
    Variants: 'tune',
    Users: 'group',
    Collections: 'layers',
    Achievements: 'emoji-events',
    Audit: 'fact-check',
    Roles: 'admin-panel-settings',
    Permissions: 'lock',
    Health: 'monitor-heart',
  };

  return map[key] || 'apps';
}

export function AppTabMenu() {
  const palette = useThemePalette();
  const { user } = useAuth();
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
  } = useTabLayer();
  const [expanded, setExpanded] = useState(false);
  const [isDragging, setIsDragging] = useState(false);
  const dragStartProgressRef = useRef(0);
  const liveProgressRef = useRef(0);
  const snapProgressRef = useRef<(toValue: number) => void>(() => {});
  const [baseRowMeasuredHeight, setBaseRowMeasuredHeight] = useState(56);

  const role = user?.role ?? Role.COLLECTOR;
  const activeTab = useMemo(() => {
    const parts = pathname.split('/').filter(Boolean);
    return parts[parts.length - 1] || 'Home';
  }, [pathname]);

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
  const rowHeight = Math.round(clamp(56 * sizeScale, 50, 64));
  const extraGap = Math.round(clamp(4 * sizeScale, 2, 8));
  const rowHorizontalPadding = Math.round(clamp(8 * sizeScale, 6, 14));
  const itemVerticalPadding = Math.round(clamp(8 * sizeScale, 6, 12));
  const itemGap = Math.round(clamp(3 * sizeScale, 2, 6));
  const notificationWrapSize = Math.round(clamp(24 * sizeScale, 22, 30));
  const notificationBadgeMin = Math.round(clamp(18 * sizeScale, 14, 22));
  const notificationBadgeHeight = Math.round(clamp(18 * sizeScale, 14, 22));
  const notificationBadgeOffsetTop = Math.round(clamp(-5 * sizeScale, -7, -3));
  const notificationBadgeOffsetRight = Math.round(clamp(-8 * sizeScale, -10, -4));
  const notificationBadgeTextSize = Math.round(clamp(9 * sizeScale, 8, 11));
  const extraHeight = extraRows.length * rowHeight + Math.max(0, extraRows.length - 1) * extraGap;
  const expandDistance = Math.max(rowHeight + 16, extraHeight || rowHeight + 16);

  const homeIconSize = Math.round(clamp(27 * sizeScale, 24, 32));
  const menuIconSize = Math.round(clamp(20 * sizeScale, 18, 23));
  const menuLabelSize = clamp(11 * sizeScale, 10, 13);
  const collapsedVisibleHeight = baseRowMeasuredHeight + Math.max(Math.round(clamp(6 * sizeScale, 4, 10)), insets.bottom);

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

  // Keep a ref always pointing to the latest snapProgress so panResponder
  // (which is memoized) never calls a stale closure.
  useEffect(() => {
    snapProgressRef.current = snapProgress;
  }, [snapProgress]);

  const renderMenuIcon = (item: { key: string }, tint: string, focused: boolean) => {
    if (item.key === 'Home') {
      const resolvedHomeSize = focused ? Math.round(homeIconSize * 1.09) : homeIconSize;
      return (
        <Image
          source={require('../../assets/images/logo-cx.transparent.png')}
          resizeMode="contain"
          style={{
            width: resolvedHomeSize,
            height: resolvedHomeSize,
            tintColor: tint,
            opacity: focused ? 1 : 0.88,
          }}
        />
      );
    }

    const iconName = resolveMaterialIconName(item.key);
    const resolvedSize = focused ? Math.round(menuIconSize * 1.09) : menuIconSize;

    if (item.key === 'Notifications') {
      return (
        <View style={[styles.notificationIconWrap, { width: notificationWrapSize, height: notificationWrapSize }]}>
          <MaterialIcons name={iconName as any} size={resolvedSize} color={tint} />
          {unreadCount > 0 ? (
            <View
              style={[
                styles.notificationBadge,
                {
                  backgroundColor: palette.destructive,
                  top: notificationBadgeOffsetTop,
                  right: notificationBadgeOffsetRight,
                  minWidth: notificationBadgeMin,
                  height: notificationBadgeHeight,
                },
              ]}
            >
              <Text style={[styles.notificationBadgeText, { fontSize: notificationBadgeTextSize }]}>{unreadCount > 99 ? '99+' : String(unreadCount)}</Text>
            </View>
          ) : null}
        </View>
      );
    }

    return <MaterialIcons name={iconName as any} size={resolvedSize} color={tint} />;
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
      <View style={styles.menuStack}>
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
          const focused = item.key === activeTab;
          const tint = focused ? activeTint : inactiveTint;

          return (
            <Pressable
              key={item.key}
              onPress={() => {
                router.navigate(`/(tabs)/${item.key}` as never);
                snapProgress(0);
              }}
              style={[styles.item, { paddingVertical: itemVerticalPadding, gap: itemGap }]}
            >
              {renderMenuIcon(item, tint, focused)}
              <Animated.View
                style={[
                  styles.labelWrap,
                  { transform: [{ translateY: labelTranslate }] },
                ]}
              >
                <Text style={[styles.label, { color: tint, fontSize: menuLabelSize, fontWeight: focused ? '700' : '600' }]} numberOfLines={1}>
                  {item.label}
                </Text>
              </Animated.View>
              {focused ? <View style={[styles.activeDot, { backgroundColor: activeTint }]} /> : null}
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
                const focused = item.key === activeTab;
                const tint = focused ? activeTint : inactiveTint;

                return (
                  <Pressable
                    key={item.key}
                    onPress={() => {
                      router.navigate(`/(tabs)/${item.key}` as never);
                      snapProgress(0);
                    }}
                    style={[styles.item, { paddingVertical: itemVerticalPadding, gap: itemGap }]}
                  >
                    {renderMenuIcon(item, tint, focused)}
                    <Text style={[styles.label, { color: tint, fontSize: menuLabelSize, fontWeight: focused ? '700' : '600' }]} numberOfLines={1}>
                      {item.label}
                    </Text>
                    {focused ? <View style={[styles.activeDot, { backgroundColor: activeTint }]} /> : null}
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
  },
  expandedPanel: {
    marginTop: 4,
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
    justifyContent: 'center',
    gap: 3,
    paddingVertical: 8,
  },
  label: {
    fontWeight: '600',
    letterSpacing: 0.35,
  },
  activeDot: {
    width: 3,
    height: 3,
    borderRadius: 1.5,
    marginTop: 3,
  },
  labelWrap: {
    minHeight: 16,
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
    color: '#ffffff',
    fontSize: 9,
    fontWeight: '700',
  },
});
