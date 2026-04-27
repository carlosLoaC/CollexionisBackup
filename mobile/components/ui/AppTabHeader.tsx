import { useSearch } from '@/contexts/SearchContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useWiki } from '@/contexts/WikiContext';
import { Role } from '@collexionis/lib';
import { Ionicons } from '@expo/vector-icons';
import { getMenuItemsForRole } from '@/constants/menuConfig';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useGlobalSearchParams, usePathname, useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Keyboard, StyleSheet, TextInput, TouchableOpacity, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { CleanScreenHeader } from './CleanScreenHeader';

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

function resolveSearchPlaceholder(tabKey: string): string {
  const map: Record<string, string> = {
    MyCollections: 'en mis colecciones...',
    Wishlist: 'en mi wishlist...',
    MyShowcase: 'en mi vitrina...',
    PublicShowcase: 'en vitrina pública...',
    MyItems: 'en mis items...',
    Wiki: 'en Wiki...',
    Suggest: 'en Wiki...',
    Votations: 'en votaciones...',
    Clans: 'en tu clan y perfiles...',
    Profile: 'en perfiles...',
    Notifications: 'en notificaciones...',
  };
  return map[tabKey] ? `Buscar ${map[tabKey]}` : 'Buscar...';
}

function resolveSuggestTitle(suggestType: 'collection' | 'item' | 'itemVersion'): string {
  if (suggestType === 'item') return 'Sugerir item';
  if (suggestType === 'itemVersion') return 'Sugerir version';
  return 'Sugerir coleccion';
}

export function AppTabHeader() {
  const palette = useThemePalette();
  const { user } = useAuth();
  const { t } = useI18n();
  const router = useRouter();
  const pathname = usePathname();
  const { width } = useWindowDimensions();
  const globalParams = useGlobalSearchParams<{ collectionName?: string }>();
  const insets = useSafeAreaInsets();
  const { headerHeight } = useTabLayer();
  const {
    query,
    setQuery,
    suggestType,
    setSuggestType,
    searchUiOpen,
    setSearchUiOpen,
    searchFocusKey,
    requestSearchFocus,
    setSearchContext,
  } = useSearch();
  const { activePanel: wikiPanel, setActivePanel: setWikiPanel } = useWiki();
  const searchInputRef = useRef<TextInput>(null);
  const searchAnim = useRef(new Animated.Value(searchUiOpen ? 1 : 0)).current;
  const openingSearchRef = useRef(false);
  const [searchRenderOpen, setSearchRenderOpen] = useState(searchUiOpen);

  const role = user?.role ?? Role.COLLECTOR;
  const sizeScale = clamp(width / 390, 0.9, 1.18);
  const headerIconSize = Math.round(clamp(20 * sizeScale, 18, 24));
  const headerButtonSize = Math.round(clamp(36 * sizeScale, 34, 44));
  const headerTitleSize = clamp(headerHeight * 0.19, 21, 30);
  const headerSubtitleSize = clamp(headerTitleSize * 0.5, 11, 15);
  const headerHorizontalPadding = Math.round(clamp(14 * sizeScale, 10, 22));
  const headerBottomPadding = Math.round(clamp(6 * sizeScale, 4, 10));
  const searchShellHeight = Math.round(clamp(38 * sizeScale, 34, 46));
  const searchHorizontalPadding = Math.round(clamp(10 * sizeScale, 8, 14));
  const searchInnerGap = Math.round(clamp(6 * sizeScale, 4, 10));
  const searchInputSize = Math.round(clamp(14 * sizeScale, 12, 16));
  const searchExpandedWidth = Math.round(clamp(width - 28, 180, 760));
  const menuItems = useMemo(() => getMenuItemsForRole(role), [role]);
  const activeTab = useMemo(() => resolveTabKey(pathname), [pathname]);

  const title = useMemo(() => {
    const activeItem = menuItems.find((item) => item.key === activeTab);
    if (activeTab === 'Suggest') {
      return resolveSuggestTitle(suggestType);
    }
    if (activeTab === 'Wiki' && wikiPanel === 'suggest') {
      return resolveSuggestTitle(suggestType);
    }
    if (activeTab === 'MyItems') {
      const collectionName = String(globalParams?.collectionName || '').trim();
      if (collectionName) return collectionName;
    }
    return resolveTabTitle(activeTab, activeItem?.label, t);
  }, [activeTab, globalParams?.collectionName, menuItems, suggestType, t, wikiPanel]);

  useEffect(() => {
    if (searchUiOpen) {
      setSearchRenderOpen(true);
      Animated.timing(searchAnim, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }).start();
      return;
    }

    if (!searchRenderOpen) return;
    Animated.timing(searchAnim, {
      toValue: 0,
      duration: 180,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: false,
    }).start(({ finished }) => {
      if (finished) {
        setSearchRenderOpen(false);
      }
    });
  }, [searchAnim, searchRenderOpen, searchUiOpen]);

  useEffect(() => {
    if (activeTab === 'Search') {
      openingSearchRef.current = false;
      return;
    }
    if (!searchUiOpen) return;
    if (openingSearchRef.current) return;
    // Changing to another tab collapses the search UI back into the header icon.
    setSearchUiOpen(false);
  }, [activeTab, searchUiOpen, setSearchUiOpen]);

  useEffect(() => {
    if (!searchUiOpen || (activeTab !== 'Search' && activeTab !== 'Wiki')) return;
    const timer = setTimeout(() => searchInputRef.current?.focus(), 110);
    return () => clearTimeout(timer);
  }, [activeTab, searchUiOpen, searchFocusKey]);

  const openSearch = () => {
    openingSearchRef.current = true;
    setSearchContext(activeTab);
    setSearchUiOpen(true);
    requestSearchFocus();
    router.push('/(tabs)/Search');
  };

  const closeSearch = () => {
    openingSearchRef.current = false;
    setSearchUiOpen(false);
    setQuery('');
    Keyboard.dismiss();
  };

  const searchCenterContent = useMemo(() => {
    if (!searchRenderOpen) return null;

    const shellIconOpacity = searchAnim.interpolate({
      inputRange: [0, 0.35, 1],
      outputRange: [1, 0.28, 0],
    });
    const inputOpacity = searchAnim.interpolate({
      inputRange: [0, 0.28, 1],
      outputRange: [0, 0.22, 1],
    });
    const closeOpacity = searchAnim.interpolate({
      inputRange: [0, 0.55, 1],
      outputRange: [0, 0.25, 1],
    });
    const shellIconTranslateX = searchAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, -8],
    });
    const inputTranslateX = searchAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [8, 0],
    });
    const closeTranslateX = searchAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [4, 0],
    });

    return (
      <Animated.View
        style={[
          styles.searchShell,
          {
            borderColor: palette.uiListBorder,
            backgroundColor: palette.uiListBg,
            alignSelf: 'flex-end',
            height: searchShellHeight,
            borderRadius: searchShellHeight / 2,
            paddingHorizontal: searchHorizontalPadding,
            gap: searchInnerGap,
            width: searchAnim.interpolate({
              inputRange: [0, 1],
              outputRange: [headerButtonSize, searchExpandedWidth],
            }),
            transform: [
              {
                scaleX: searchAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.96, 1],
                }),
              },
            ],
            opacity: searchAnim,
          },
        ]}
      >
        <Animated.View
          style={{
            opacity: shellIconOpacity,
            transform: [
              {
                translateX: shellIconTranslateX,
              },
              {
                scale: searchAnim.interpolate({
                  inputRange: [0, 1],
                  outputRange: [1, 0.84],
                }),
              },
            ],
          }}
        >
          <Ionicons name="search" size={Math.max(14, headerIconSize - 3)} color={palette.textSecondary} />
        </Animated.View>

        <Animated.View style={[styles.searchInputWrap, { opacity: inputOpacity, transform: [{ translateX: inputTranslateX }] }]}>
          <TextInput
            ref={searchInputRef}
            value={query}
            onChangeText={setQuery}
            placeholder={resolveSearchPlaceholder(activeTab)}
            placeholderTextColor={palette.textSecondary}
            style={[styles.searchInput, { color: palette.ivoryWhite, fontSize: searchInputSize }]}
            returnKeyType="search"
            autoCorrect={false}
            autoCapitalize="none"
          />
        </Animated.View>

        <Animated.View style={{ opacity: closeOpacity, transform: [{ translateX: closeTranslateX }] }} pointerEvents={searchUiOpen ? 'auto' : 'none'}>
          <TouchableOpacity onPress={closeSearch} style={styles.searchClose} hitSlop={8} activeOpacity={0.8}>
            <Ionicons name="close" size={Math.max(15, headerIconSize - 4)} color={palette.textSecondary} />
          </TouchableOpacity>
        </Animated.View>
      </Animated.View>
    );
  }, [
    headerIconSize,
    headerButtonSize,
    palette.ivoryWhite,
    palette.textSecondary,
    palette.uiListBg,
    palette.uiListBorder,
    query,
    searchAnim,
    searchExpandedWidth,
    searchRenderOpen,
    searchUiOpen,
    setQuery,
    activeTab,
    searchHorizontalPadding,
    searchInnerGap,
    searchInputSize,
    searchShellHeight,
  ]);

  const trailing = useMemo(() => {
    const trailingOpacity = searchAnim.interpolate({
      inputRange: [0, 0.45, 1],
      outputRange: [1, 0.35, 0],
    });
    const trailingScale = searchAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [1, 0.88],
    });
    const trailingTranslateX = searchAnim.interpolate({
      inputRange: [0, 1],
      outputRange: [0, 10],
    });

    return (
      <Animated.View
        pointerEvents={searchUiOpen ? 'none' : 'auto'}
        style={[
          styles.trailingWrap,
          {
            opacity: trailingOpacity,
            transform: [{ translateX: trailingTranslateX }, { scale: trailingScale }],
          },
        ]}
      >
        <TouchableOpacity
          style={[
            styles.iconButton,
            { width: headerButtonSize, height: headerButtonSize, borderRadius: headerButtonSize / 2 },
          ]}
          onPress={openSearch}
          activeOpacity={0.8}
        >
          <Ionicons name="search" size={headerIconSize} color={palette.ivoryWhite} />
        </TouchableOpacity>
      </Animated.View>
    );
  }, [
    searchUiOpen,
    palette.ivoryWhite,
    headerIconSize,
    headerButtonSize,
    searchAnim,
    openSearch,
  ]);

  const resolvedTitle = searchRenderOpen ? '' : title;

  return (
    <View
      style={[
        styles.wrapper,
        {
          height: headerHeight,
          paddingTop: Math.max(insets.top + 8, 12),
        },
      ]}
      pointerEvents="box-none"
    >
      <CleanScreenHeader
        title={resolvedTitle}
        centerContent={searchCenterContent}
        centerContentFullWidth={searchRenderOpen}
        trailing={trailing}
        containerStyle={[
          styles.headerContainer,
          {
            paddingHorizontal: headerHorizontalPadding,
            paddingBottom: headerBottomPadding,
          },
        ]}
        titleStyle={{
          color: palette.ivoryWhite,
          fontSize: headerTitleSize,
        }}
        subtitleStyle={{
          fontSize: headerSubtitleSize,
        }}
      />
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
  trailingWrap: {
    flexDirection: 'row',
    gap: 8,
    alignItems: 'flex-end',
  },
  iconButton: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  searchShell: {
    height: 38,
    borderRadius: 999,
    borderWidth: 1,
    paddingHorizontal: 10,
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    paddingVertical: 0,
  },
  searchInputWrap: {
    flex: 1,
    justifyContent: 'center',
  },
  searchClose: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
