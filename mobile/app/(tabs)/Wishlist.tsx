import { CollectionCard } from '@/components/features/Collection.card';
import { CollectionList } from '@/components/features/Collection.list';
import { ItemCard } from '@/components/features/Item.card';
import { ItemList } from '@/components/features/Item.list';
import { ItemVersionCard } from '@/components/features/ItemVersion.card';
import { ItemVersionList } from '@/components/features/ItemVersion.list';
import { CollectionInspector } from '@/components/inspectors/Collection.inspector';
import { ItemInspector } from '@/components/inspectors/Item.inspector';
import type { WishlistChangedPatch } from '@/common/hooks/useItemInspector';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useWishlistViewMode } from '@/contexts/WishlistViewModeContext';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { usePinchViewMode } from '@/hooks/use-pinch-view-mode';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { shouldRefreshForTopic, subscribeInventoryRefresh } from '@/utils/inventory-refresh-events';
import { billingApi, tradingApi, wikiApi } from '@collexionis/lib';
import type { PlanInfo, TokenBalance } from '@collexionis/lib';
import { useIsFocused } from '@react-navigation/native';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import type { ContextualChip } from '@/components/ui/ContextualHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { ViewModeTransition } from '@/components/ui/ViewModeTransition';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  Text,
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
  agentEnabled: boolean;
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
  const entriesRef = useRef<WishlistEntry[]>([]);
  useEffect(() => {
    entriesRef.current = entries;
  }, [entries]);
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

  const wishlistChips = useMemo<ContextualChip[]>(() => {
    const balance = tokenBalance?.balance ?? 0;
    const agentsCount = entries.filter((e) => e.agentEnabled).length;
    const advisorsCount = entries.filter((e) => e.trackerEnabled && !e.agentEnabled).length;
    return [
      {
        key: 'advisors',
        icon: 'megaphone',
        iconFamily: 'ionicons' as const,
        label: '',
        value: advisorsCount,
        tone: 'info' as const,
      },
      {
        key: 'agents',
        icon: 'incognito',
        iconFamily: 'material' as const,
        label: '',
        value: agentsCount,
        tone: 'info' as const,
      },
      {
        key: 'tokens',
        icon: 'coins',
        iconFamily: 'fontawesome5' as const,
        label: '',
        value: balance,
        tone: 'cta' as const,
        onPress: () => router.navigate('/(tabs)/Wallet' as never),
      },
    ];
  }, [tokenBalance?.balance, entries, currentPlan, router]);

  const wishlistHeaderOverlay = useMemo(
    () => <CollectorLayerHeader title="menu.items.Wishlist" header={{ chips: wishlistChips }} />,
    [wishlistChips],
  );

  useHeaderOverlay({ ownerId: headerOwnerId, content: wishlistHeaderOverlay, priority: 10 });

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
      // Plan Maestro §3.5 stale-while-revalidate: solo mostramos loader si NO
      // tenemos entries pintadas todavia. Si ya hay cards en pantalla, la
      // revalidacion ocurre silenciosa y reemplazamos al final (sin
      // remontar el shell, sin parpadear).
      setLoading((prev) => (showLoader && entriesRef.current.length === 0 ? true : prev));
      setError(null);
      const normalizedRows = await localFirst<any[]>({
        key: `@trading/wishlistEntries:${userId}`,
        fetcher: () => tradingApi.getMyWishlistEntries(userId) as Promise<any[]>,
        staleMs: 10 * 60_000,
      });
      console.log('[wishlist] normalizedRows count', normalizedRows?.length ?? 0, 'sample', normalizedRows?.[0]);

      const hydrated = await Promise.all(
        normalizedRows.map(async (row) => {
          const kind = normalizeWishlistKind(row.targetType);
          if (!kind) {
            console.warn('[wishlist] dropped: unknown targetType', { targetType: row.targetType, row });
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
            if (!details) {
              console.warn('[wishlist] dropped: details null', { kind, targetId: row.targetId });
              return null;
            }

            // Normaliza la forma para que las cards de Wishlist consuman el
            // mismo contrato que Library / CollectionItems (campos planos:
            // collectionName, publisherName, tagName, year, variantsCount).
            const flattenItemDetails = (raw: any, sourceItem?: any) => {
              const itemRow = sourceItem || raw || {};
              const collection = itemRow?.collection || raw?.collection || {};
              const publisher = collection?.publisher || {};
              const collectionTag = collection?.collectionTag || {};
              const versions = Array.isArray(itemRow?.versions) ? itemRow.versions : [];
              return {
                ...raw,
                collectionId: raw?.collectionId || itemRow?.collectionId || collection?.id,
                collectionName: raw?.collectionName || collection?.name,
                publisherName: raw?.publisherName || publisher?.name,
                tagName: raw?.tagName || collectionTag?.name || raw?.collectionTagName,
                collectionTagName: raw?.collectionTagName || collectionTag?.name,
                year: raw?.year ?? itemRow?.year ?? collection?.year,
                variantsCount: raw?.variantsCount ?? versions.length,
              };
            };
            const flattenCollectionDetails = (raw: any) => {
              const publisher = raw?.publisher || {};
              const collectionTag = raw?.collectionTag || {};
              return {
                ...raw,
                publisherName: raw?.publisherName || publisher?.name,
                tagName: raw?.tagName || collectionTag?.name || raw?.collectionTagName,
                collectionTagName: raw?.collectionTagName || collectionTag?.name,
                totalItemsCount: raw?.totalItemsCount ?? raw?.totalItems,
              };
            };

            const normalizedDetails =
              kind === 'collection'
                ? flattenCollectionDetails(details)
                : kind === 'item'
                  ? flattenItemDetails(details, details)
                  : flattenItemDetails(details, details?.item);

            return {
              key: `${kind}:${row.id}`,
              kind,
              wishlistId: row.id,
              targetId: row.targetId,
              trackerEnabled: row.trackerEnabled,
              agentEnabled: Boolean(row.trackerAllowAutoBid || row.trackerAllowAutoPurchase || row.trackerAllowAutoTrade),
              data: normalizedDetails,
            } as WishlistEntry;
          } catch (e) {
            console.warn('[wishlist] dropped: fetch error', { kind, targetId: row.targetId, err: (e as any)?.message ?? String(e) });
            return null;
          }
        }),
      );

      const nextEntries = hydrated.filter((entry): entry is WishlistEntry => Boolean(entry));
      console.log('[wishlist] hydrated', { kept: nextEntries.length, dropped: normalizedRows.length - nextEntries.length });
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

  // ── Optimistic mutations ───────────────────────────────────────────────
  // Apply local patches sent by inspectors so toggles / removes update the
  // grid + chip counters instantly, without a full network refetch.
  const applyWishlistPatch = useCallback((patch?: WishlistChangedPatch) => {
    if (!patch) {
      void fetchWishlist();
      return;
    }
    if (patch.kind === 'removed') {
      setEntries((prev) => prev.filter((e) => e.wishlistId !== patch.wishlistId));
      return;
    }
    if (patch.kind === 'updated') {
      setEntries((prev) =>
        prev.map((e) =>
          e.wishlistId === patch.wishlistId
            ? {
                ...e,
                trackerEnabled: patch.trackerEnabled ?? e.trackerEnabled,
                agentEnabled: patch.agentEnabled ?? e.agentEnabled,
              }
            : e,
        ),
      );
      return;
    }
    // 'added' from inspector cannot be hydrated locally (we don't have the
    // wiki details preloaded); fall back to a background refetch so the new
    // card appears, but the rest of the grid keeps its in-memory state.
    void fetchWishlist();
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
    () => listHeaderSpacer,
    [listHeaderSpacer],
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
      const badge: 'advisor' | 'agent' | null = item.agentEnabled
        ? 'agent'
        : item.trackerEnabled
          ? 'advisor'
          : null;
      return (
        <CollectionCard
          id={collectionId ? String(collectionId) : undefined}
          name={name}
          tagName={
            details.collectionTag?.name ||
            details.tagName ||
            details.collectionTagName
          }
          imageUrl={details.imageUrl}
          manufacturer={details.publisherName}
          year={details.year}
          copiesCount={0}
          ownedItemsCount={0}
          itemsCount={details.totalItemsCount ?? details.collection?.totalItems ?? 0}
          completionPercentage={0}
          size={isSingleColumn ? 'md' : 'compact'}
          cardWidthOverride={!isSingleColumn ? gridCardWidth : undefined}
          imageHeightOverride={!isSingleColumn ? gridImageHeight : undefined}
          containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
          nickname={undefined}
          wishlistBadge={badge}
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
    const badge: 'advisor' | 'agent' | null = item.agentEnabled
      ? 'agent'
      : item.trackerEnabled
        ? 'advisor'
        : null;
    if (isVersion) {
      return (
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
          wishlistBadge={badge}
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
      );
    }

    return (
      <ItemCard
        id={details.id ? String(details.id) : undefined}
        name={displayName}
        number={displayNumber}
        tagName={details.tagName || details.collectionTagName}
        variantsCount={details.variantsCount}
        copiesCount={0}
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
        wishlistBadge={badge}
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
    );
  };

  const renderListEntry = ({ item }: { item: WishlistEntry }) => {
    const badge: 'advisor' | 'agent' | null = item.agentEnabled
      ? 'agent'
      : item.trackerEnabled
        ? 'advisor'
        : null;
    if (item.kind === 'collection') {
      const details = item.data || {};
      const id = String(details.id || item.key);

      return (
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
          wishlistBadge={badge}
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
          wishlistBadge={badge}          onSelect={() => {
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
      );
    }

    return (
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
        wishlistBadge={badge}        onSelect={() => {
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
    );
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
        wishlistAgentEnabled={collectionInspectorEntry?.agentEnabled}
        onWishlistChanged={applyWishlistPatch}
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
        wishlistAgentEnabled={itemInspectorEntry?.agentEnabled}
        wishlistTargetType={itemInspectorEntry?.kind}
        wishlistTargetId={itemInspectorEntry?.targetId}
        onWishlistChanged={applyWishlistPatch}
        onClose={() => {
          setItemInspectorEntry(null);
          setInspectorOrigin(null);
        }}
      />
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: 'transparent',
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
