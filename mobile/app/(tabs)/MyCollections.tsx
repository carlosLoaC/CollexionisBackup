import { CollectionCard } from '@/components/features/Collection.card';
import { CollectionList } from '@/components/features/Collection.list';
import { MyCollectionInspector } from '@/components/inspectors/MyCollection.inspector';
import { useMyCollectionsSource } from '@/contexts/MyCollectionsSourceContext';
import { useMyCollectionsViewMode } from '@/contexts/MyCollectionsViewModeContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { usePinchViewMode } from '@/hooks/use-pinch-view-mode';
import { shouldRefreshForTopic, subscribeInventoryRefresh } from '@/utils/inventory-refresh-events';
import { inventoryApi } from '@collexionis/lib';
import { useIsFocused } from '@react-navigation/native';
import { TabLoadingState } from '@/components/ui/TabLoadingState';
import { ServiceErrorCard } from '@/components/ui/ServiceErrorCard';
import { TabScreen } from '@/components/ui/TabScreen';
import { ViewModeTransition } from '@/components/ui/ViewModeTransition';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { useAuth } from '@/contexts/AuthContext';
import { useRouter } from 'expo-router';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useMemo, useState } from 'react';
import {
    FlatList,
    GestureResponderEvent,
    StyleSheet,
    Text,
    View
} from 'react-native';
import { PinchGestureHandler } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';
import WishlistScreen from './Wishlist';

export default function MyCollectionsScreen() {
  const palette = useThemePalette();
  const router = useRouter();
  const { user, actorId } = useAuth();
  const ui = useCollectorResponsive();
  const { contentTopInset, menuHeight } = useTabLayer();
  const isFocused = useIsFocused();

  const density = ui.isLg ? 'md' : ui.density;
  const isXs = ui.isXs;
  const cardColumns = ui.cardColumns;

  const { viewMode, setViewMode } = useMyCollectionsViewMode();
  const { source } = useMyCollectionsSource();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [collections, setCollections] = useState<any[]>([]);
  const [inspectorVisible, setInspectorVisible] = useState(false);
  const [inspectorCollectionId, setInspectorCollectionId] = useState<string | null>(null);
  const [inspectorCollectionCopies, setInspectorCollectionCopies] = useState<any[]>([]);
  const [inspectorSelectedCopyId, setInspectorSelectedCopyId] = useState<string | null>(null);
  const [inspectorCollectionBaseId, setInspectorCollectionBaseId] = useState<string | null>(null);
  const [inspectorOrigin, setInspectorOrigin] = useState<{ x: number; y: number } | null>(null);
  const [refreshSequence, setRefreshSequence] = useState(0);
  const listHeaderSpacer = useMemo(() => <View style={{ height: contentTopInset }} />, [contentTopInset]);
  const listFooterSpacer = useMemo(() => <View style={{ height: menuHeight }} />, [menuHeight]);

  const { onPinchStateChange } = usePinchViewMode({
    currentMode: viewMode,
    setMode: (mode) => setViewMode(mode === 'checklist' ? 'list' : mode),
    allowedModes: ['card', 'list'],
    enabled: source !== 'wishlist',
  });

  const resolvedActorId = useMemo(() => actorId || user?.actorId || null, [actorId, user?.actorId]);
  const myCollectionsWelcome = useTabWelcomeContent('MyCollections');
  const fetchCollections = async (options?: { showLoader?: boolean }) => {
    const showLoader = options?.showLoader ?? false;
    if (!resolvedActorId) {
      setCollections([]);
      setError('No se detecto actor autenticado para cargar tus colecciones.');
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
      const items = await inventoryApi.getMyCollections(resolvedActorId, 1, 500);
      const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });
      const sorted = [...items].sort((left: any, right: any) => {
        const leftName = String(left.collection?.name || left.name || '').trim();
        const rightName = String(right.collection?.name || right.name || '').trim();
        const byName = collator.compare(leftName, rightName);
        if (byName !== 0) return byName;

        const leftNick = String(left.nickname || '').trim();
        const rightNick = String(right.nickname || '').trim();
        const byNickname = collator.compare(leftNick, rightNick);
        if (byNickname !== 0) return byNickname;

        const leftCreated = String(left.createdAt || '');
        const rightCreated = String(right.createdAt || '');
        if (leftCreated !== rightCreated) return leftCreated < rightCreated ? -1 : 1;

        const leftId = String(left.id || '');
        const rightId = String(right.id || '');
        return collator.compare(leftId, rightId);
      });
      setCollections(sorted);
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Error al cargar tus colecciones';
      setError(message);
      setCollections([]);
    } finally {
      if (showLoader) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchCollections({ showLoader: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedActorId]);

  useEffect(() => {
    if (!isFocused || refreshSequence === 0) return;
    // Always refresh on focus regain so collection metrics are current after item mutations.
    fetchCollections();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshSequence, isFocused]);

  useEffect(() => {
    const unsubscribe = subscribeInventoryRefresh((topic) => {
      if (shouldRefreshForTopic(topic, ['collections', 'items'])) {
        // Refresh immediately even off-focus so metrics are warm when user returns.
        fetchCollections();
        if (!isFocused) {
          setRefreshSequence((prev) => prev + 1);
        }
      }
    });
    return unsubscribe;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resolvedActorId, isFocused]);

  const hasCollections = collections.length > 0;

  const resolveCollectionNewState = (row: any) => {
    const incomingNewCount = Number(row?.incomingNewItemsCount ?? 0) || 0;
    const isCollectionNew = String(row?.status ?? '').trim().toUpperCase() === 'NEW';

    return {
      incomingNewCount,
      hasIncomingNewItems: incomingNewCount > 0,
      isCollectionNew,
    };
  };

  const handleOpenItems = (userCollection: any) => {
    const userCollectionId = userCollection.id;
    const collectionId = userCollection.collectionId;
    const collectionName = userCollection.collection?.name;
    const incomingNewCount = Number(userCollection?.incomingNewItemsCount ?? 0) || 0;
    if (!collectionId || !userCollectionId) return;

    router.push({
      pathname: '/MyItems',
      params: {
        collectionId,
        collectionName,
        userCollectionId,
        focusNew: incomingNewCount > 0 ? '1' : '0',
      },
    } as any);
  };

  const handleOpenInspector = (userCollection: any, origin?: { x: number; y: number }) => {
    const id = userCollection.id;
    if (!id) return;
    const baseCollectionId = userCollection.collectionId || null;
    if (origin) setInspectorOrigin(origin);
    setInspectorCollectionId(String(id));
    setInspectorCollectionCopies([userCollection]);
    setInspectorSelectedCopyId(String(id));
    setInspectorCollectionBaseId(baseCollectionId ? String(baseCollectionId) : null);
    setInspectorVisible(true);
  };

  const renderCardMode = () => {
    const computedColumns = cardColumns;
    const isSingleColumn = computedColumns === 1;
    const gridGap = isXs ? 8 : ui.rowGap;
    const gridPadding = ui.gutter;
    const gridCardWidth = Math.floor((ui.width - gridPadding * 2 - gridGap) / 2);
    const gridImageHeight = gridCardWidth * (150 / 160);

    return (
      <FlatList
        data={collections}
        key={`cols-${computedColumns}-${density}`}
        numColumns={computedColumns}
        showsVerticalScrollIndicator={false}
        columnWrapperStyle={
          isSingleColumn
            ? undefined
            : [styles.cardGrid, { paddingHorizontal: gridPadding, columnGap: gridGap, marginBottom: ui.rowGap }]
        }
        contentContainerStyle={
          isSingleColumn
            ? [styles.cardContentSingle, { paddingHorizontal: ui.gutter, gap: ui.sectionGap, paddingBottom: Math.max(menuHeight + 20, 112) }]
            : [styles.cardContentContainer, { paddingTop: isXs ? 2 : 6, gap: ui.sectionGap, paddingBottom: Math.max(menuHeight + 20, 112) }]
        }
        keyExtractor={(item, index) =>
          String(item.id || index)
        }
        ListHeaderComponent={listHeaderSpacer}
        ListFooterComponent={listFooterSpacer}
        renderItem={({ item: userCollection }) => (
          (() => {
            const { incomingNewCount, hasIncomingNewItems, isCollectionNew } = resolveCollectionNewState(userCollection);
            return (
          <CollectionCard
            id={userCollection.collectionId}
            name={userCollection.name || userCollection.collection?.name}
            tagName={userCollection.tagName || userCollection.collectionTagName}
            nickname={userCollection.nickname}
            imageUrl={userCollection.primaryImageUrl || userCollection.imageUrl}
            manufacturer={userCollection.publisherName}
            copiesCount={userCollection.copiesCount ?? 0}
            itemsCount={userCollection.totalItemsCount ?? userCollection.collection?.totalItems}
            ownedItemsCount={userCollection.ownedItemsCount || 0}
            missingItemsCount={userCollection.missingItemsCount}
            completionPercentage={userCollection.completionPercentage ?? 0}
            year={userCollection.year}
            isNew={hasIncomingNewItems}
            newCount={incomingNewCount}
            isCollectionNew={isCollectionNew}
            size={isSingleColumn ? 'md' : 'compact'}
            cardWidthOverride={!isSingleColumn ? gridCardWidth : undefined}
            imageHeightOverride={!isSingleColumn ? gridImageHeight : undefined}
            containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
            onSelect={() => handleOpenItems(userCollection)}
            onLongPress={(event: GestureResponderEvent) =>
              handleOpenInspector(userCollection, {
                x: event.nativeEvent.pageX,
                y: event.nativeEvent.pageY,
              })
            }
            delayLongPress={400}
          />
            );
          })()
        )}
      />
    );
  };

  const renderListMode = () => (
    <FlatList
      data={collections}
      contentContainerStyle={[styles.listContentContainer, { paddingBottom: Math.max(menuHeight + 20, 112) }]}
      keyExtractor={(item, index) => String(item.id || index)}
      ListHeaderComponent={listHeaderSpacer}
      ListFooterComponent={listFooterSpacer}
      renderItem={({ item }) => (
        (() => {
          const { incomingNewCount, hasIncomingNewItems, isCollectionNew } = resolveCollectionNewState(item);
          return (
        <CollectionList
          id={item.collectionId}
          name={item.name || item.collection?.name}
          tagName={item.tagName || item.collectionTagName}
          nickname={item.nickname}
          imageUrl={item.primaryImageUrl || item.imageUrl}
          manufacturer={item.publisherName}
          copiesCount={item.copiesCount ?? 0}
          ownedItemsCount={item.ownedItemsCount || 0}
          missingItemsCount={item.missingItemsCount}
          totalItemsCount={item.totalItemsCount ?? item.collection?.totalItems}
          completionPercentage={item.completionPercentage ?? 0}
          year={item.year}
          isNew={hasIncomingNewItems}
          newCount={incomingNewCount}
          isCollectionNew={isCollectionNew}
          density={density}
          onSelect={() => handleOpenItems(item)}
          onLongPress={(event: GestureResponderEvent) =>
            handleOpenInspector(item, {
              x: event.nativeEvent.pageX,
              y: event.nativeEvent.pageY,
            })
          }
          delayLongPress={500}
        />
          );
        })()
      )}
    />
  );

  if (source === 'wishlist') {
    return <WishlistScreen />;
  }

  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          <PinchGestureHandler onHandlerStateChange={onPinchStateChange}>
            <View collapsable={false} style={styles.gestureRoot}>
              <ViewModeTransition mode={viewMode} style={styles.gestureRoot}>
                {loading ? (
                  <TabLoadingState />
                ) : error ? (
                  <View style={[styles.errorContainer, { paddingTop: contentTopInset, paddingHorizontal: ui.gutter }]}>
                    <ServiceErrorCard error={error} onRetry={() => fetchCollections({ showLoader: true })} />
                  </View>
                ) : !hasCollections ? (
                  <View
                    style={[
                      styles.nativeWelcomeContainer,
                      {
                        paddingTop: contentTopInset,
                        paddingHorizontal: 16,
                        paddingBottom: Math.max(menuHeight, 20),
                      },
                    ]}
                  >
                    <TabWelcome content={myCollectionsWelcome} />
                  </View>
                ) : viewMode === 'card' ? (
                  renderCardMode()
                ) : (
                  renderListMode()
                )}
              </ViewModeTransition>
            </View>
          </PinchGestureHandler>
        </SafeAreaView>

        <MyCollectionInspector
          visible={inspectorVisible}
          userCollectionId={inspectorCollectionId}
          collectionId={inspectorCollectionBaseId}
          copies={inspectorCollectionCopies}
          selectedCopyId={inspectorSelectedCopyId}
          origin={inspectorOrigin}
          onClose={() => {
            setInspectorVisible(false);
            setInspectorOrigin(null);
            setInspectorCollectionCopies([]);
            setInspectorSelectedCopyId(null);
            setInspectorCollectionBaseId(null);
          }}
        />
      </View>
    </TabScreen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  safeArea: { flex: 1 },
  gestureRoot: { flex: 1 },

  cardGrid: {
    justifyContent: 'flex-start',
    marginBottom: 12,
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

  listContentContainer: {
    paddingTop: 2,
    paddingBottom: 120,
  },

  centerContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  errorContainer: {
    flex: 1,
    justifyContent: 'flex-start',
  },

  nativeWelcomeContainer: {
    flex: 1,
    alignItems: 'stretch',
    justifyContent: 'flex-start',
  },
});
