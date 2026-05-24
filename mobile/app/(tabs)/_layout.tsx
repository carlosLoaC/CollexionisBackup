import { LoadingOverlayProvider } from '@/contexts/LoadingOverlayContext';
import { CollectionItemsViewModeProvider } from '@/contexts/CollectionItemsViewModeContext';
import { LibraryViewModeProvider } from '@/contexts/LibraryViewModeContext';
import { NotificationsProvider } from '@/contexts/NotificationsContext';
import { TabLayerProvider } from '@/contexts/TabLayerContext';
import { WikiProvider } from '@/contexts/WikiContext';
import { WishlistViewModeProvider } from '@/contexts/WishlistViewModeContext';
import { Role } from '@collexionis/lib';
import { AppTabHeader } from '@/components/ui/AppTabHeader';
import { AppTabMenu } from '@/components/ui/AppTabMenu';
import { GlobalLoadingOverlay } from '@/components/ui/GlobalLoadingOverlay';
import { getMenuItemsForRole } from '@/constants/menuConfig';
import { getPermissionsForRole } from '@/constants/rolePermissions';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { Tabs, usePathname } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';
import { useTabLayer } from '@/contexts/TabLayerContext';

function resolveTabKeyFromPathname(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  return parts[parts.length - 1] || 'Home';
}

export default function TabsLayout() {
  return (
    <TabLayerProvider>
      <LibraryViewModeProvider>
        <WishlistViewModeProvider>
          <CollectionItemsViewModeProvider>
            <WikiProvider>
              <NotificationsProvider>
                <LoadingOverlayProvider>
                  <TabsLayoutInner />
                </LoadingOverlayProvider>
              </NotificationsProvider>
            </WikiProvider>
          </CollectionItemsViewModeProvider>
        </WishlistViewModeProvider>
      </LibraryViewModeProvider>
    </TabLayerProvider>
  );
}

function TabsLayoutInner() {
  const palette = useThemePalette();
  const { user } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const { hasHeaderOverlayForTab } = useTabLayer();

  // COLLECTOR-only beta mode: until we ship Seller/Commerce/Company/System
  // flows to Play, the mobile app must look and behave as a collector-only
  // product. This avoids leaking admin/business surfaces to closed-testing
  // users and removes any risk of Play review rejection due to internal
  // tooling visible in the menu. Flip EXPO_PUBLIC_MOBILE_ONLY_COLLECTOR=false
  // to unlock the full role matrix once those surfaces are production-ready.
  const COLLECTOR_ONLY_MODE = process.env.EXPO_PUBLIC_MOBILE_ONLY_COLLECTOR !== 'false';
  const role = COLLECTOR_ONLY_MODE ? Role.COLLECTOR : (user?.role ?? Role.COLLECTOR);

  // Obtener los items del menú para el rol actual
  const menuItems = useMemo(() => getMenuItemsForRole(role), [role]);
  const rolePermissions = useMemo(() => getPermissionsForRole(role), [role]);

  // Mapear los items del menú a las tabs de Expo Router
  const tabs = useMemo(() => {
    const labelByKey = new Map(menuItems.map((item) => [item.key, item.label]));
    const visibleTabNames = new Set(menuItems.map((item) => item.key));

    const visibleTabs = menuItems.map((item) => ({
      name: item.key,
      title: t(`menu.items.${item.key}`) || item.label,
    }));

    // Keep screens routable if role has permission, even when not present in current visual menu rows.
    const hiddenPermittedTabs = rolePermissions.tabs
      .filter((tabName) => !visibleTabNames.has(tabName))
      .map((tabName) => ({
        name: tabName,
        title: t(`menu.items.${tabName}`) || labelByKey.get(tabName) || tabName,
      }));

    return [...visibleTabs, ...hiddenPermittedTabs].filter(
      (tab, index, array) => array.findIndex((item) => item.name === tab.name) === index,
    );
  }, [menuItems, rolePermissions.tabs, t]);

  const tabsOpacity = useRef(new Animated.Value(0)).current;
  const tabsTranslateY = useRef(new Animated.Value(10)).current;

  // Header-first per-tab fade gate.
  //
  // When the user changes tabs, the body must NOT paint before the header has
  // registered its final shape (overlay) for the new tab. Otherwise the body
  // appears first with default geometry while the header swaps a frame later
  // — exactly the flicker reported and forbidden by the
  // hydration-first-render rule.
  //
  // Strategy: keep an Animated.Value `bodyOpacity` that resets to 0 on every
  // pathname change and only fades to 1 when the active tab's header overlay
  // is registered, OR after a short safety timeout for tabs that legitimately
  // never register an overlay (the path-based fallback header already painted).
  const activeTabKey = useMemo(() => resolveTabKeyFromPathname(pathname), [pathname]);
  const bodyOpacity = useRef(new Animated.Value(0)).current;
  const [bodyVisibleForTab, setBodyVisibleForTab] = useState<string | null>(null);
  const headerReadyForActive = hasHeaderOverlayForTab(activeTabKey);

  // Reset on tab change: park body at opacity 0 immediately and clear the
  // "visible" marker so the next reveal animates again.
  useEffect(() => {
    bodyOpacity.setValue(0);
    setBodyVisibleForTab((prev) => (prev === activeTabKey ? prev : null));
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTabKey]);

  // Reveal: trigger fade-in as soon as the header is ready for this tab,
  // or unconditionally after a short safety window (tabs that never register
  // a custom overlay still get a smooth reveal because the path-based
  // CollectorLayerHeader fallback paints synchronously with the path change).
  useEffect(() => {
    if (bodyVisibleForTab === activeTabKey) return;
    let cancelled = false;
    const reveal = () => {
      if (cancelled) return;
      setBodyVisibleForTab(activeTabKey);
      Animated.timing(bodyOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }).start();
    };
    if (headerReadyForActive) {
      // Header registered: defer one frame so the overlay paints before the
      // body fade-in starts (avoids same-frame race).
      const raf = requestAnimationFrame(reveal);
      return () => {
        cancelled = true;
        cancelAnimationFrame(raf);
      };
    }
    // Safety timeout: for tabs without a custom overlay (fallback header is
    // synchronous), reveal after a short window so we don't deadlock.
    const timeoutId = setTimeout(reveal, 280);
    return () => {
      cancelled = true;
      clearTimeout(timeoutId);
    };
  }, [activeTabKey, bodyOpacity, bodyVisibleForTab, headerReadyForActive]);

  useEffect(() => {
    const animation = Animated.parallel([
      Animated.timing(tabsOpacity, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.timing(tabsTranslateY, {
        toValue: 0,
        duration: 240,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
    ]);

    animation.start();
    return () => animation.stop();
  }, [tabsOpacity, tabsTranslateY]);

  return (
    <View style={styles.root}>
      <Animated.View style={{ flex: 1, opacity: tabsOpacity, transform: [{ translateY: tabsTranslateY }] }}>
        <Animated.View style={{ flex: 1, opacity: bodyOpacity }}>
        <Tabs
          screenOptions={{
            headerShown: false,
            lazy: true,
            sceneStyle: { backgroundColor: 'transparent' },
            tabBarStyle: {
              display: 'none',
              backgroundColor: 'transparent',
              borderTopColor: 'transparent',
            },
            tabBarActiveTintColor: palette.accentGold,
            tabBarInactiveTintColor: palette.textSecondary,
          }}
          tabBar={() => null}
        >
          {tabs.map(tab => (
            <Tabs.Screen
              key={tab.name}
              name={tab.name}
              options={{ title: tab.title }}
            />
          ))}
          {/* Chat detail screen — accessible via router.push, not shown in tab bar */}
          <Tabs.Screen
            name="[transactionId]"
            options={{ href: null, headerShown: false, title: '' }}
          />
        </Tabs>
        </Animated.View>
      </Animated.View>

      <AppTabHeader />
      <AppTabMenu />
      <GlobalLoadingOverlay />
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
});
