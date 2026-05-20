import { LoadingOverlayProvider } from '@/contexts/LoadingOverlayContext';
import { CollectionItemsViewModeProvider } from '@/contexts/CollectionItemsViewModeContext';
import { LibraryViewModeProvider } from '@/contexts/LibraryViewModeContext';
import { NotificationsProvider } from '@/contexts/NotificationsContext';
import { ShowcaseViewModeProvider } from '@/contexts/ShowcaseViewModeContext';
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
import { Tabs } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

export default function TabsLayout() {
  return (
    <TabLayerProvider>
      <LibraryViewModeProvider>
        <WishlistViewModeProvider>
          <CollectionItemsViewModeProvider>
            <ShowcaseViewModeProvider>
              <WikiProvider>
                <NotificationsProvider>
                  <LoadingOverlayProvider>
                    <TabsLayoutInner />
                  </LoadingOverlayProvider>
                </NotificationsProvider>
              </WikiProvider>
            </ShowcaseViewModeProvider>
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
