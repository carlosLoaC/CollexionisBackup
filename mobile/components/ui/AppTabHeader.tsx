import { useSearch } from '@/contexts/SearchContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { Role } from '@collexionis/lib';
import { getMenuItemsForRole } from '@/constants/menuConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useGlobalSearchParams, usePathname } from 'expo-router';
import { useMemo } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CollectorLayerHeader } from './CollectorLayerHeader';

function resolveTabKey(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  return parts[parts.length - 1] || 'Home';
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

function resolveTabTitle(
  key: string,
  fallbackLabel: string | undefined,
  t: (translationKey: string) => string
): string {
  const translated = t(`menu.items.${key}`);
  if (translated && translated !== `menu.items.${key}`) {
    return translated;
  }
  return fallbackLabel || key;
}

function resolveSuggestTitle(suggestType: 'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'publisher'): string {
  if (suggestType === 'collectionTag') return 'suggest.titleCollectionTag';
  if (suggestType === 'publisher') return 'suggest.titlePublisher';
  if (suggestType === 'item') return 'suggest.titleItem';
  if (suggestType === 'itemVersion') return 'suggest.titleItemVersion';
  return 'suggest.titleCollection';
}

export function AppTabHeader() {
  const { user } = useAuth();
  const { t } = useI18n();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const globalParams = useGlobalSearchParams<{ collectionName?: string }>();
  const insets = useSafeAreaInsets();
  const { headerHeight, getHeaderOverlayForTab } = useTabLayer();
  const { suggestType } = useSearch();

  const role = user?.role ?? Role.COLLECTOR;
  const sizeScale = clamp(width / 390, 0.9, 1.18);
  const headerHorizontalPadding = Math.round(clamp(14 * sizeScale, 10, 22));
  const headerBottomPadding = Math.round(clamp(6 * sizeScale, 4, 10));
  const headerTopOffset = Math.round(clamp(2 * sizeScale, 1, 4));
  const menuItems = useMemo(() => getMenuItemsForRole(role), [role]);
  const activeTab = useMemo(() => resolveTabKey(pathname), [pathname]);

  const title = useMemo(() => {
    const activeItem = menuItems.find((item) => item.key === activeTab);
    if (activeTab === 'Suggest') {
      return resolveSuggestTitle(suggestType);
    }
    if (activeTab === 'CollectionItems') {
      const collectionName = String(globalParams?.collectionName || '').trim();
      if (collectionName) return collectionName;
    }
    return resolveTabTitle(activeTab, activeItem?.label, t);
  }, [activeTab, globalParams?.collectionName, menuItems, suggestType, t]);

  const resolvedTitle = title;
  // Tab-scoped overlay selection: never paints content registered by an
  // inactive tab. While a new tab mounts/loads, this returns null and the
  // path-based <CollectorLayerHeader/> below acts as the instant fallback,
  // so the header is always coherent with the current pathname.
  const headerOverlayContent = getHeaderOverlayForTab(activeTab);

  return (
    <View
      style={[
        styles.wrapper,
        {
          height: headerHeight,
          paddingTop: Math.max(insets.top + 8, 12) + headerTopOffset,
        },
      ]}
      pointerEvents="box-none"
    >
      <View
        style={[
          styles.headerContainer,
          {
            paddingHorizontal: headerHorizontalPadding,
            paddingBottom: headerBottomPadding,
          },
        ]}
      >
        {headerOverlayContent ? (
          headerOverlayContent
        ) : (
          <CollectorLayerHeader title={resolvedTitle} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    zIndex: 40,
    justifyContent: 'flex-start',
  },
  headerContainer: {
    paddingHorizontal: 14,
    paddingBottom: 6,
  },
});
