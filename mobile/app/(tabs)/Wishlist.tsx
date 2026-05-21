import { AdSlotBanner } from '@/components/ads/AdSlotBanner';
import { CollectionCard } from '@/components/features/Collection.card';
import { CollectionList } from '@/components/features/Collection.list';
import { ItemCard } from '@/components/features/Item.card';
import { ItemList } from '@/components/features/Item.list';
import { ItemVersionCard } from '@/components/features/ItemVersion.card';
import { ItemVersionList } from '@/components/features/ItemVersion.list';
import { WishlistTrackerButton } from '@/components/features/WishlistTracker.button';
import { CollectionInspector } from '@/components/inspectors/Collection.inspector';
import { ItemInspector } from '@/components/inspectors/Item.inspector';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useWishlistViewMode } from '@/contexts/WishlistViewModeContext';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { usePinchViewMode } from '@/hooks/use-pinch-view-mode';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { shouldRefreshForTopic, subscribeInventoryRefresh } from '@/utils/inventory-refresh-events';
import { billingApi, tradingApi, wikiApi } from '@collexionis/lib';
import type { PlanInfo, TokenBalance } from '@collexionis/lib';
import { useIsFocused } from '@react-navigation/native';
import { localFirst, saveLocalSnapshot } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { ViewModeTransition } from '@/components/ui/ViewModeTransition';
import { withAlpha } from '@/constants/globals';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { PinchGestureHandler } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

type WishlistEntry = {
  key: string;
  kind: 'collection' | 'item' | 'itemVersion';
  wishlistId: string;
  targetId: string;
  trackerEnabled: boolean;
  data: any;
};

const listCollator = new Intl.Collator('es', {
  numeric: true,
  sensitivity: 'base',
});

export default function Screen() {
  const palette = useThemePalette();
  const router = useRouter();
  const { width } = useWindowDimensions();
  const isFocused = useIsFocused();
  const { user, actorId } = useAuth();
  const userId = useMemo(() => actorId || user?.id || null, [actorId, user?.id]);
  const { contentTopInset, menuHeight, screenHeight } = useTabLayer();
  const { viewMode, setViewMode } = useWishlistViewMode();
  const density = width < 360 ? 'xs' : width < 420 ? 'sm' : 'md';
  const isXs = density === 'xs';
  const isSm = density === 'sm';
  const [entries, setEntries] = useState<WishlistEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collectionInspector, setCollectionInspector] = useState<any | null>(null);
  const [collectionInspectorEntry, setCollectionInspectorEntry] = useState<WishlistEntry | null>(null);
  const [itemInspectorEntry, setItemInspectorEntry] = useState<WishlistEntry | null>(null);
  const [inspectorOrigin, setInspectorOrigin] = useState<{ x: number; y: number } | null>(null);
  const [refreshSequence, setRefreshSequence] = useState(0);
  const { t } = useI18n();
  const { onPinchStateChange } = usePinchViewMode({
    currentMode: viewMode,
    setMode: (mode) => setViewMode(mode === 'checklist' ? 'list' : mode),
    allowedModes: ['card', 'list'],
  });
  const globalTopInset = useMemo(
    () => getGlobalTabPreContentInset(contentTopInset, screenHeight),
    [contentTopInset, screenHeight],
  );
  const listHeaderSpacer = useMemo(() => <View style={{ height: globalTopInset }} />, [globalTopInset]);
  const listFooterSpacer = useMemo(() => <View style={{ height: menuHeight }} />, [menuHeight]);
  const buildCollectionItemsParams = useCallback((raw: {
    collectionId?: string | number;
    collectionName?: string;
    ownedItemsCount?: unknown;
    totalItemsCount?: unknown;
    copiesCount?: unknown;
  }) => {
    const collectionId = String(raw?.collectionId || '').trim();
    const collectionName = raw?.collectionName;
    const params: Record<string, string> = {
      collectionId,
      collectionName: String(collectionName || ''),
    };

    const owned = Number(raw?.ownedItemsCount);
    const total = Number(raw?.totalItemsCount);
    const copies = Number(raw?.copiesCount);

    if (Number.isFinite(owned) && owned >= 0) {
      params.initialOwnedItems = String(Math.round(owned));
    }
    if (Number.isFinite(total) && total >= 0) {
      params.initialTotalItems = String(Math.round(total));
    }
    if (Number.isFinite(copies) && copies >= 0) {
      params.initialCopiesCount = String(Math.round(copies));
    }

    return params;
  }, []);

  // ── Advisor / Agent state ──────────────────────────────────────────────────
  const [advisorOpen, setAdvisorOpen] = useState(false);
  const [advisorQuery, setAdvisorQuery] = useState('');
  const [advisorResponse, setAdvisorResponse] = useState<string | null>(null);
  const [advisorLoading, setAdvisorLoading] = useState(false);
  const headerOwnerId = 'Tab:Wishlist';
  const [planInfo, setPlanInfo] = useState<PlanInfo | null>(null);
  const [tokenBalance, setTokenBalance] = useState<TokenBalance | null>(null);

  useEffect(() => {
    if (!userId) return;
    // Plan Maestro 2026 §3.5 — local-first: pinta desde disco al instante
    // y revalida en background cuando el snapshot está stale.
    Promise.all([
      localFirst<PlanInfo>({
        key: `@wallet/plan:${userId}`,
        fetcher: () => billingApi.getPlanInfo(userId),
        staleMs: 24 * 60 * 60_000,
        onLocalHit: (value) => setPlanInfo(value),
      }),
      localFirst<TokenBalance>({
        key: `@wallet/balance:${userId}`,
        fetcher: () => billingApi.getTokenBalance(userId),
        staleMs: 5 * 60_000,
        onLocalHit: (value) => setTokenBalance(value),
      }),
    ])
      .then(([plan, tokens]) => {
        setPlanInfo(plan);
        setTokenBalance(tokens);
      })
      .catch(() => {});
  }, [userId]);

  const currentPlan = planInfo?.subscriptionPlan ?? 'FREE';

  const wishlistChips = useMemo(() => {
    const balance = tokenBalance?.balance ?? 0;
    return [
      {
        key: 'wallet',
        icon: 'wallet' as const,
        label: '',
        value: balance,
        tone: 'cta' as const,
        onPress: () => router.navigate('/(tabs)/Wallet' as never),
      },
    ];
  }, [tokenBalance?.balance, router]);

  const wishlistHeaderOverlay = useMemo(
    () => <CollectorLayerHeader title="menu.items.Wishlist" header={{ chips: wishlistChips }} />,
    [wishlistChips],
  );

  useHeaderOverlay({ ownerId: headerOwnerId, content: wishlistHeaderOverlay, priority: 10 });

  const handleAdvisorQuery = async () => {
    if (!advisorQuery.trim() || advisorLoading) return;
    if (currentPlan === 'FREE') {
      Alert.alert(t('wishlist.advisor.requiresPlan'));
      return;
    }
    setAdvisorLoading(true);
    try {
      await billingApi.chargeTokens('DEBIT_ADVISOR_QUERY', undefined, 'Wishlist Advisor query');
      setAdvisorResponse(`${t('wishlist.advisor.response')}: "${advisorQuery.trim()}"`);
      setTokenBalance((prev) => {
        if (!prev) return prev;
        const next = { ...prev, balance: Math.max(0, prev.balance - 2) };
        if (userId) void saveLocalSnapshot(`@wallet/balance:${userId}`, next);
        return next;
      });
      setAdvisorQuery('');
    } catch (e: any) {
      const msg: string = e?.message ?? '';
      if (msg.toLowerCase().includes('insuf') || msg.toLowerCase().includes('insufficient')) {
        Alert.alert(t('wishlist.advisor.insuffTokens'));
      } else {
        Alert.alert('Error', msg || 'Error al consultar el Advisor');
      }
    } finally {
      setAdvisorLoading(false);
    }
  };

  const handleAgentActivate = async () => {
    if (currentPlan !== 'PRO') {
      Alert.alert(t('wishlist.advisor.agentRequiresPro'));
      return;
    }
    try {
      await billingApi.chargeTokens('DEBIT_AGENT_ACTIVATION', undefined, 'Wishlist Agent activation');
      setTokenBalance((prev) => {
        if (!prev) return prev;
        const next = { ...prev, balance: Math.max(0, prev.balance - 5) };
        if (userId) void saveLocalSnapshot(`@wallet/balance:${userId}`, next);
        return next;
      });
      Alert.alert(t('wishlist.advisor.agentTitle'), 'Agente activado exitosamente.');
    } catch (e: any) {
      Alert.alert('Error', e?.message ?? 'Error al activar el Agente');
    }
  };

  const handleOpenCollectionInspector = (entry: WishlistEntry, origin: { x: number; y: number }) => {
    setCollectionInspector(entry.data || null);
    setCollectionInspectorEntry(entry);
    setItemInspectorEntry(null);
    setInspectorOrigin(origin);
  };

  const handleOpenItemInspector = (entry: WishlistEntry, origin: { x: number; y: number }) => {
    setCollectionInspector(null);
    setCollectionInspectorEntry(null);
    setItemInspectorEntry(entry);
    setInspectorOrigin(origin);
  };

  const normalizeWishlistKind = (targetType: unknown): 'collection' | 'item' | 'itemVersion' | null => {
    const value = String(targetType || '').trim().toUpperCase();
    if (value === 'COLLECTION') return 'collection';
    if (value === 'ITEM') return 'item';
    if (value === 'ITEM_VERSION') return 'itemVersion';
    return null;
  };

  const getWishlistEntryName = (entry: WishlistEntry): string => {
    const details = entry.data || {};
    if (entry.kind === 'collection') {
      return String(details.name || '').trim();
    }
    if (entry.kind === 'itemVersion') {
      return String(details.versionName || details.name || details.versionCode || '').trim();
    }
    return String(details.name || details.number || '').trim();
  };

  const fetchWishlist = useCallback(async (options?: { showLoader?: boolean }) => {
    const showLoader = options?.showLoader ?? false;
    if (!userId) {
      setEntries([]);
      if (showLoader) {
        setLoading(false);
      }
      return;
    }
    try {
      if (showLoader) {
        setLoading(true);
      }
      setError(null);
      const normalizedRows = await localFirst<any[]>({
        key: `@trading/wishlistEntries:${userId}`,
        fetcher: () => tradingApi.getMyWishlistEntries(userId) as Promise<any[]>,
        staleMs: 10 * 60_000,
      });

      const hydrated = await Promise.all(
        normalizedRows.map(async (row) => {
          const kind = normalizeWishlistKind(row.targetType);
          if (!kind) {
            return null;
          }

          try {
            let details: any = null;
            if (kind === 'collection') {
              details = await localFirst<any>({
                key: `@wiki/collection:${row.targetId}`,
                fetcher: () => wikiApi.getCollection(row.targetId),
                staleMs: 24 * 60 * 60_000,
              });
            } else if (kind === 'item') {
              details = await localFirst<any>({
                key: `@wiki/item:${row.targetId}`,
                fetcher: () => wikiApi.getItem(row.targetId),
                staleMs: 24 * 60 * 60_000,
              });
            } else {
              details = await localFirst<any>({
                key: `@wiki/itemVersion:${row.targetId}`,
                fetcher: () => wikiApi.getItemVersion(row.targetId),
                staleMs: 24 * 60 * 60_000,
              });
            }
            if (!details) return null;

            return {
              key: `${kind}:${row.id}`,
              kind,
              wishlistId: row.id,
              targetId: row.targetId,
              trackerEnabled: row.trackerEnabled,
              data: details,
            } as WishlistEntry;
          } catch {
            return null;
          }
        }),
      );

      const nextEntries = hydrated.filter((entry): entry is WishlistEntry => Boolean(entry));
      nextEntries.sort((left, right) => listCollator.compare(getWishlistEntryName(left), getWishlistEntryName(right)));
      setEntries(nextEntries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al cargar wishlist');
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  }, [userId]);

  useEffect(() => {
    fetchWishlist({ showLoader: true });
  }, [fetchWishlist]);

  useEffect(() => {
    if (!isFocused || refreshSequence === 0) return;
    fetchWishlist();
  }, [fetchWishlist, isFocused, refreshSequence]);

  useEffect(() => {
    const unsubscribe = subscribeInventoryRefresh((topic) => {
      if (shouldRefreshForTopic(topic, ['wishlist', 'items', 'collections'])) {
        if (isFocused) {
          fetchWishlist();
        } else {
          setRefreshSequence((prev) => prev + 1);
        }
      }
    });
    return unsubscribe;
  }, [fetchWishlist, isFocused]);

  const renderEmptyState = () => null;
  const hasResults = entries.length > 0;

  const listHeaderComponent = useMemo(
    () => (
      <>
        {listHeaderSpacer}
        {hasResults ? (
          <AdSlotBanner
            placement="MOBILE_WISHLIST"
            actorId={userId}
            plan={currentPlan}
            style={{ marginHorizontal: 14, marginBottom: 6 }}
          />
        ) : null}
      </>
    ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [listHeaderSpacer, userId, currentPlan, hasResults],
  );

  const toggleTrackerForEntry = useCallback(
    async (entry: WishlistEntry) => {
      if (!userId) return;
      const nextValue = !entry.trackerEnabled;
      setEntries((prev) => prev.map((row) => (row.wishlistId === entry.wishlistId ? { ...row, trackerEnabled: nextValue } : row)));
      try {
        await tradingApi.updateWishlistTracker(entry.wishlistId, userId, { trackerEnabled: nextValue });
      } catch {
        setEntries((prev) => prev.map((row) => (row.wishlistId === entry.wishlistId ? { ...row, trackerEnabled: entry.trackerEnabled } : row)));
      }
    },
    [userId],
  );

  const renderCardEntry = ({ item }: { item: WishlistEntry }) => {
    const isSingleColumn = isXs;
    const gridGap = isXs ? 8 : 12;
    const gridPadding = isXs ? 10 : isSm ? 12 : 16;
    const gridCardWidth = Math.floor((width - gridPadding * 2 - gridGap) / 2);
    const gridImageHeight = gridCardWidth * (150 / 160);

    if (item.kind === 'collection') {
      const details = item.data || {};
      const name = details.name;
      const collectionId = details.id;

      return (
        <View style={styles.entryShell}>
          <CollectionCard
            name={name}
            tagName={
              details.collectionTag?.name ||
              details.tagName ||
              details.collectionTagName
            }
            imageUrl={details.imageUrl}
            manufacturer={details.publisherName}
            year={details.year}
            size={isSingleColumn ? 'md' : 'compact'}
            cardWidthOverride={!isSingleColumn ? gridCardWidth : undefined}
            imageHeightOverride={!isSingleColumn ? gridImageHeight : undefined}
            containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
            nickname={undefined}
            onSelect={() => {
              if (!collectionId) return;
              router.push({
                pathname: '/CollectionItems',
                params: buildCollectionItemsParams({
                  collectionId: String(collectionId),
                  collectionName: name,
                  ownedItemsCount: details.ownedItemsCount,
                  totalItemsCount: details.totalItemsCount ?? details.collection?.totalItems,
                  copiesCount: details.copiesCount,
                }),
              } as any);
            }}
            onLongPress={(event) =>
              handleOpenCollectionInspector(item, {
                x: event.nativeEvent.pageX,
                y: event.nativeEvent.pageY,
              })
            }
            delayLongPress={180}
          />
          <View style={styles.trackerWrapCard}>
            <WishlistTrackerButton enabled={item.trackerEnabled} onPress={() => void toggleTrackerForEntry(item)} />
          </View>
        </View>
      );
    }

    const details = item.data || {};
    const isVersion = item.kind === 'itemVersion';
    const collectionId = details.collectionId || details.collection?.id;
    const collectionName = details.collectionName;
    const publisherName = details.publisherName;
    const publicationYear = details.year;
    const condition = details.condition;
    const displayName = isVersion ? details.versionName || details.name || `Version ${details.versionCode || ''}` : details.name || `Item ${details.number || ''}`;
    const displayNumber = isVersion ? details.versionCode || details.number : details.number;

    if (isVersion) {
      return (
        <View style={styles.entryShell}>
          <ItemVersionCard
            name={displayName}
            number={displayNumber}
            imageUrl={details.imageUrl}
            collectionName={collectionName}
            manufacturer={publisherName}
            year={publicationYear}
            condition={condition}
            rarity={details.rarity}
            size={isSingleColumn ? 'md' : 'compact'}
            cardWidthOverride={!isSingleColumn ? gridCardWidth : undefined}
            imageHeightOverride={!isSingleColumn ? gridImageHeight : undefined}
            containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
            owned={false}
            onSelect={() => {
              if (!collectionId) return;
              router.push({
                pathname: '/CollectionItems',
                params: buildCollectionItemsParams({ collectionId: String(collectionId), collectionName }),
              } as any);
            }}
            onLongPress={(event) =>
              handleOpenItemInspector(item, {
                x: event.nativeEvent.pageX,
                y: event.nativeEvent.pageY,
              })
            }
            delayLongPress={180}
          />
          <View style={styles.trackerWrapCard}>
            <WishlistTrackerButton enabled={item.trackerEnabled} onPress={() => void toggleTrackerForEntry(item)} />
          </View>
        </View>
      );
    }

    return (
      <View style={styles.entryShell}>
        <ItemCard
          name={displayName}
          number={displayNumber}
          imageUrl={details.imageUrl}
          collectionName={collectionName}
          manufacturer={publisherName}
          year={publicationYear}
          condition={condition}
          rarity={details.rarity}
          size={isSingleColumn ? 'md' : 'compact'}
          cardWidthOverride={!isSingleColumn ? gridCardWidth : undefined}
          imageHeightOverride={!isSingleColumn ? gridImageHeight : undefined}
          containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
          nickname={undefined}
          owned={false}
          onSelect={() => {
            if (!collectionId) return;
            router.push({
              pathname: '/CollectionItems',
              params: buildCollectionItemsParams({ collectionId: String(collectionId), collectionName }),
            } as any);
          }}
          onLongPress={(event) =>
            handleOpenItemInspector(item, {
              x: event.nativeEvent.pageX,
              y: event.nativeEvent.pageY,
            })
          }
          delayLongPress={180}
        />
        <View style={styles.trackerWrapCard}>
          <WishlistTrackerButton enabled={item.trackerEnabled} onPress={() => void toggleTrackerForEntry(item)} />
        </View>
      </View>
    );
  };

  const renderListEntry = ({ item }: { item: WishlistEntry }) => {
    if (item.kind === 'collection') {
      const details = item.data || {};
      const id = String(details.id || item.key);

      return (
        <View style={styles.entryShellList}>
          <CollectionList
            id={id}
            name={details.name}
            tagName={
              details.collectionTag?.name ||
              details.tagName ||
              details.collectionTagName
            }
            imageUrl={details.imageUrl}
            manufacturer={details.publisherName}
            year={details.year}
            density={density}
            nickname={undefined}
            onSelect={() => {
              const collectionId = details.id;
              const collectionName = details.name;
              if (!collectionId) return;
              router.push({
                pathname: '/CollectionItems',
                params: buildCollectionItemsParams({
                  collectionId: String(collectionId),
                  collectionName,
                  ownedItemsCount: details.ownedItemsCount,
                  totalItemsCount: details.totalItemsCount ?? details.collection?.totalItems,
                  copiesCount: details.copiesCount,
                }),
              } as any);
            }}
            onLongPress={(event) =>
              handleOpenCollectionInspector(item, {
                x: event.nativeEvent.pageX,
                y: event.nativeEvent.pageY,
              })
            }
            delayLongPress={180}
          />
          <View style={styles.trackerWrapList}>
            <WishlistTrackerButton enabled={item.trackerEnabled} onPress={() => void toggleTrackerForEntry(item)} compact />
          </View>
        </View>
      );
    }

    const details = item.data || {};
    const isVersion = item.kind === 'itemVersion';
    const collectionId = details.collectionId || details.collection?.id;
    const collectionName = details.collectionName;
    const publisherName = details.publisherName;
    const publicationYear = details.year;
    const condition = details.condition;
    const displayName = isVersion ? details.versionName || details.name || `Version ${details.versionCode || ''}` : details.name || `Item ${details.number || ''}`;
    const displayNumber = isVersion ? details.versionCode || details.number : details.number;

    if (isVersion) {
      return (
        <View style={styles.entryShellList}>
          <ItemVersionList
            id={String(details.id || item.targetId || item.key)}
            name={displayName}
            number={displayNumber}
            imageUrl={details.imageUrl}
            collectionName={collectionName}
            manufacturer={publisherName}
            year={publicationYear}
            condition={condition}
            rarity={details.rarity}
            density={density}
            userStatus="WISHLISTED"
            onSelect={() => {
              if (!collectionId) return;
              router.push({
                pathname: '/CollectionItems',
                params: buildCollectionItemsParams({ collectionId: String(collectionId), collectionName }),
              } as any);
            }}
            onLongPress={(event) =>
              handleOpenItemInspector(item, {
                x: event.nativeEvent.pageX,
                y: event.nativeEvent.pageY,
              })
            }
            delayLongPress={180}
          />
          <View style={styles.trackerWrapList}>
            <WishlistTrackerButton enabled={item.trackerEnabled} onPress={() => void toggleTrackerForEntry(item)} compact />
          </View>
        </View>
      );
    }

    return (
      <View style={styles.entryShellList}>
        <ItemList
          id={String(details.id || item.targetId || item.key)}
          name={displayName}
          number={displayNumber}
          imageUrl={details.imageUrl}
          collectionName={collectionName}
          manufacturer={publisherName}
          year={publicationYear}
          condition={condition}
          rarity={details.rarity}
          density={density}
          nickname={undefined}
          userStatus="WISHLISTED"
          onSelect={() => {
            if (!collectionId) return;
            router.push({
              pathname: '/CollectionItems',
              params: buildCollectionItemsParams({ collectionId: String(collectionId), collectionName }),
            } as any);
          }}
          onLongPress={(event) =>
            handleOpenItemInspector(item, {
              x: event.nativeEvent.pageX,
              y: event.nativeEvent.pageY,
            })
          }
          delayLongPress={180}
        />
        <View style={styles.trackerWrapList}>
          <WishlistTrackerButton enabled={item.trackerEnabled} onPress={() => void toggleTrackerForEntry(item)} compact />
        </View>
      </View>
    );
  };

  // Styles derived from palette (computed inline to access palette)
  const dynStyles = {
    fabAdvisor: {
      backgroundColor: withAlpha(palette.primary, 0.92),
    },
    modalOverlay: {
      backgroundColor: withAlpha('#000', 0.55),
    },
    modalSheet: {
      backgroundColor: palette.background ?? palette.card,
      borderTopLeftRadius: 20,
      borderTopRightRadius: 20,
    },
    modalTitle: { color: palette.text },
    modalTokens: { color: palette.primary },
    requirementText: { color: withAlpha(palette.text, 0.55) },
    queryInput: {
      borderColor: withAlpha(palette.primary, 0.3),
      color: palette.text,
      backgroundColor: withAlpha(palette.collectorSurface, 0.6),
    },
    sendBtn: { backgroundColor: palette.primary },
    sendBtnDisabled: { backgroundColor: withAlpha(palette.primary, 0.4) },
    sendBtnText: { color: palette.primaryForeground ?? '#fff' },
    responseArea: {
      backgroundColor: withAlpha(palette.collectorSurface, 0.7),
      borderColor: withAlpha(palette.primary, 0.2),
    },
    responseText: { color: withAlpha(palette.text, 0.85) },
    agentBtn: {
      borderColor: withAlpha(palette.primary, 0.5),
    },
    agentBtnText: { color: palette.primary },
    divider: { backgroundColor: withAlpha(palette.text, 0.1) },
  };
  const inspectorItem = useMemo(() => {
    if (!itemInspectorEntry) return null;
    const details = itemInspectorEntry.data || {};
    if (itemInspectorEntry.kind === 'itemVersion') {
      return {
        ...details,
        id: details.itemId || details.id,
        itemId: details.itemId || details.id,
        itemVersionId: details.id,
        name: details.versionName || details.name,
        number: details.versionCode || details.number,
      };
    }
    return details;
  }, [itemInspectorEntry]);
  const inspectorItemId = useMemo(() => {
    if (!itemInspectorEntry || !inspectorItem) return '';
    if (itemInspectorEntry.kind === 'itemVersion') {
      return String(inspectorItem.itemId || inspectorItem.id || '');
    }
    return String(inspectorItem.id || '');
  }, [itemInspectorEntry, inspectorItem]);
  const inspectorItemCollectionName = inspectorItem?.collection?.name || inspectorItem?.collectionName;

  // Welcome / Welcome+Error / Loading -> patron canonico unificado del ecosistema
  if (loading || error || !hasResults) {
    return (
      <ApiDataTab
        title="menu.items.Wishlist"
        loading={loading}
        error={error}
        onRefresh={() => void fetchWishlist()}
      >
        {/* empty -> ApiDataTab renders TabWelcome automatically */}
      </ApiDataTab>
    );
  }

  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          <PinchGestureHandler onHandlerStateChange={onPinchStateChange}>
                <View collapsable={false} style={styles.gestureRoot}>
                  <ViewModeTransition mode={viewMode} style={styles.gestureRoot}>
                    {viewMode === 'card' ? (
                      <FlatList
                        data={entries}
                        key="wishlist-card"
                        numColumns={isXs ? 1 : 2}
                        keyExtractor={(entry) => entry.key}
                        columnWrapperStyle={
                          isXs
                            ? undefined
                            : [styles.cardGrid, { paddingHorizontal: isXs ? 10 : isSm ? 12 : 16, columnGap: isXs ? 8 : 12 }]
                        }
                        contentContainerStyle={isXs ? styles.cardContentSingle : styles.cardContentContainer}
                        ListHeaderComponent={listHeaderComponent}
                        ListFooterComponent={listFooterSpacer}
                        renderItem={renderCardEntry}
                        showsVerticalScrollIndicator={false}
                      />
                    ) : (
                      <FlatList
                        data={entries}
                        key="wishlist-list"
                        keyExtractor={(entry) => entry.key}
                        contentContainerStyle={styles.listContentContainer}
                        ListHeaderComponent={listHeaderComponent}
                        ListFooterComponent={listFooterSpacer}
                        renderItem={renderListEntry}
                        showsVerticalScrollIndicator={false}
                      />
                    )}
                  </ViewModeTransition>
                </View>
              </PinchGestureHandler>
        </SafeAreaView>
      </View>
      <CollectionInspector
        visible={!!collectionInspector}
        collection={collectionInspector}
        wishlistEntryId={collectionInspectorEntry?.wishlistId}
        wishlistTrackerEnabled={collectionInspectorEntry?.trackerEnabled}
        onWishlistChanged={() => {
          void fetchWishlist();
        }}
        origin={inspectorOrigin}
        onClose={() => {
          setCollectionInspector(null);
          setCollectionInspectorEntry(null);
          setInspectorOrigin(null);
        }}
      />
      <ItemInspector
        visible={!!itemInspectorEntry}
        origin={inspectorOrigin}
        item={inspectorItem}
        copies={[]}
        selectedCopyId={null}
        collectionName={inspectorItemCollectionName}
        wishlistEntryId={itemInspectorEntry?.wishlistId}
        wishlistTrackerEnabled={itemInspectorEntry?.trackerEnabled}
        wishlistTargetType={itemInspectorEntry?.kind}
        wishlistTargetId={itemInspectorEntry?.targetId}
        onWishlistChanged={() => {
          void fetchWishlist();
        }}
        onClose={() => {
          setItemInspectorEntry(null);
          setInspectorOrigin(null);
        }}
      />
      {/* ── Advisor floating action button ──────────────────────────────────── */}
      <Pressable
        style={[
          styles.fabAdvisor,
          dynStyles.fabAdvisor,
          { bottom: menuHeight + 14 },
        ]}
        onPress={() => setAdvisorOpen(true)}
        accessibilityLabel={t('wishlist.advisor.activate')}
      >
        <Text style={styles.fabAdvisorText}>🤖</Text>
      </Pressable>

      {/* ── Advisor Modal ────────────────────────────────────────────────────── */}
      <Modal
        visible={advisorOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setAdvisorOpen(false)}
      >
        <Pressable style={[styles.modalOverlay, dynStyles.modalOverlay]} onPress={() => setAdvisorOpen(false)} />
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          style={styles.kvContainer}
        >
          <View style={[styles.modalSheet, dynStyles.modalSheet]}>
            {/* Header */}
            <View style={styles.modalHeader}>
              <Text style={[styles.modalTitle, dynStyles.modalTitle]}>
                {t('wishlist.advisor.title')}
              </Text>
              {tokenBalance ? (
                <Text style={[styles.modalTokens, dynStyles.modalTokens]}>
                  {t('wishlist.advisor.tokenBalance', { count: Number(tokenBalance.balance) })}
                </Text>
              ) : null}
              <Pressable onPress={() => setAdvisorOpen(false)} hitSlop={12}>
                <Text style={[styles.closeBtn, dynStyles.modalTitle]}>
                  {t('wishlist.advisor.close')}
                </Text>
              </Pressable>
            </View>

            <View style={[styles.divider, dynStyles.divider]} />

            <ScrollView style={styles.modalBody} keyboardShouldPersistTaps="handled">
              {/* Plan restriction for FREE users */}
              {currentPlan === 'FREE' ? (
                <Text style={[styles.requirementText, dynStyles.requirementText]}>
                  {t('wishlist.advisor.requiresPlan')}
                </Text>
              ) : null}

              {/* Query input */}
              <TextInput
                style={[styles.queryInput, dynStyles.queryInput]}
                value={advisorQuery}
                onChangeText={setAdvisorQuery}
                placeholder={t('wishlist.advisor.askPlaceholder')}
                placeholderTextColor={withAlpha(palette.text, 0.35)}
                multiline
                numberOfLines={3}
                editable={currentPlan !== 'FREE' && !advisorLoading}
              />

              {/* Send button */}
              <Pressable
                style={[
                  styles.sendBtn,
                  advisorLoading || !advisorQuery.trim() ? dynStyles.sendBtnDisabled : dynStyles.sendBtn,
                ]}
                onPress={() => void handleAdvisorQuery()}
                disabled={advisorLoading || !advisorQuery.trim()}
              >
                <Text style={[styles.sendBtnText, dynStyles.sendBtnText]}>
                  {advisorLoading ? t('wishlist.advisor.sending') : t('wishlist.advisor.send')}
                </Text>
              </Pressable>

              {/* Response area */}
              {advisorResponse ? (
                <View style={[styles.responseArea, dynStyles.responseArea]}>
                  <Text style={[styles.responseText, dynStyles.responseText]}>{advisorResponse}</Text>
                </View>
              ) : null}

              {/* Agent button */}
              <View style={[styles.divider, dynStyles.divider, { marginVertical: 12 }]} />
              <Text style={[styles.modalTitle, dynStyles.modalTitle, styles.agentSectionTitle]}>
                {t('wishlist.advisor.agentTitle')}
              </Text>
              <Pressable
                style={[styles.agentBtn, dynStyles.agentBtn]}
                onPress={() => void handleAgentActivate()}
              >
                <Text style={[styles.agentBtnText, dynStyles.agentBtnText]}>
                  {t('wishlist.advisor.agentActivate')}
                </Text>
              </Pressable>
              {currentPlan !== 'PRO' ? (
                <Text style={[styles.requirementText, dynStyles.requirementText]}>
                  {t('wishlist.advisor.agentRequiresPro')}
                </Text>
              ) : null}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  fabAdvisor: {
    position: 'absolute',
    right: 16,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
    zIndex: 50,
  },
  fabAdvisorText: { fontSize: 20 },
  modalOverlay: {
    position: 'absolute',
    inset: 0,
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
  },
  kvContainer: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalSheet: {
    maxHeight: '80%',
    paddingTop: 8,
    paddingHorizontal: 16,
    paddingBottom: 32,
    gap: 10,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    gap: 8,
  },
  modalTitle: {
    flex: 1,
    fontSize: 16,
    fontWeight: '700',
  },
  modalTokens: {
    fontSize: 13,
    fontWeight: '600',
  },
  closeBtn: {
    fontSize: 13,
    fontWeight: '500',
  },
  divider: {
    height: 1,
    marginVertical: 2,
  },
  modalBody: {
    gap: 10,
  },
  requirementText: {
    fontSize: 13,
    marginBottom: 8,
  },
  queryInput: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    minHeight: 80,
    textAlignVertical: 'top',
    marginBottom: 8,
  },
  sendBtn: {
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 10,
  },
  sendBtnText: {
    fontSize: 14,
    fontWeight: '700',
  },
  responseArea: {
    borderWidth: 1,
    borderRadius: 10,
    padding: 12,
    marginBottom: 8,
  },
  responseText: { fontSize: 14 },
  agentSectionTitle: {
    flex: 0,
    marginBottom: 8,
  },
  agentBtn: {
    borderWidth: 1,
    borderRadius: 10,
    paddingVertical: 12,
    alignItems: 'center',
    marginBottom: 6,
  },
  agentBtnText: {
    fontSize: 14,
    fontWeight: '600',
  },
  safeArea: { flex: 1 },
  gestureRoot: { flex: 1 },
  emptyState: {
    width: '100%',
  },
  cardContentContainer: {
    paddingBottom: 120,
    gap: 14,
  },
  cardContentSingle: {
    paddingHorizontal: 16,
    paddingBottom: 120,
    gap: 18,
    alignItems: 'center',
  },
  cardGrid: {
    justifyContent: 'flex-start',
    marginBottom: 14,
  },
  listContentContainer: {
    paddingBottom: 120,
    gap: 8,
  },
  errorText: {
    paddingHorizontal: 16,
    paddingBottom: 12,
    fontSize: 12,
  },
  entryShell: {
    position: 'relative',
  },
  trackerWrapCard: {
    position: 'absolute',
    right: 8,
    bottom: 8,
    zIndex: 7,
  },
  entryShellList: {
    position: 'relative',
    marginBottom: 2,
  },
  trackerWrapList: {
    position: 'absolute',
    right: 8,
    top: 6,
    zIndex: 7,
  },
});
