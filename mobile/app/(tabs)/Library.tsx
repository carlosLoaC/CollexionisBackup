import { CollectionCard } from '@/components/features/Collection.card';
import { CollectionList } from '@/components/features/Collection.list';
import { StaggeredAppear } from '@/components/features/_shared/StaggeredAppear';
import { CollectionInspector } from '@/components/inspectors/Collection.inspector';
import { useLibraryViewMode } from '@/contexts/LibraryViewModeContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { usePinchViewMode } from '@/hooks/use-pinch-view-mode';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { useInventoryLibrary } from '@/stores/inventory';
import type { DisplayCollection } from '@collexionis/lib/models';
import { useIsFocused } from '@react-navigation/native';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { TabScreen } from '@/components/ui/TabScreen';
import { ViewModeTransition } from '@/components/ui/ViewModeTransition';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useRouter } from 'expo-router';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useMemo, useState } from 'react';
import {
    FlatList,
    GestureResponderEvent,
    StyleSheet,
    View
} from 'react-native';
import { PinchGestureHandler } from 'react-native-gesture-handler';
import { SafeAreaView } from 'react-native-safe-area-context';

const collectionCollator = new Intl.Collator('es', { sensitivity: 'base', numeric: true });

function compareCollections(left: DisplayCollection, right: DisplayCollection) {
  const leftName = String(left.collection?.name || left.name || '').trim();
  const rightName = String(right.collection?.name || right.name || '').trim();
  const byName = collectionCollator.compare(leftName, rightName);
  if (byName !== 0) return byName;

  const leftNick = String(left.nickname || '').trim();
  const rightNick = String(right.nickname || '').trim();
  const byNickname = collectionCollator.compare(leftNick, rightNick);
  if (byNickname !== 0) return byNickname;

  const leftCreatedAt = left.createdAt instanceof Date ? left.createdAt.getTime() : 0;
  const rightCreatedAt = right.createdAt instanceof Date ? right.createdAt.getTime() : 0;
  if (leftCreatedAt !== rightCreatedAt) return leftCreatedAt - rightCreatedAt;

  return collectionCollator.compare(String(left.id || ''), String(right.id || ''));
}

export default function LibraryScreen() {
  const router = useRouter();
  const { user, actorId } = useAuth();
  const { t } = useI18n();
  const ui = useCollectorResponsive();
  const { contentTopInset, menuCollapsedVisualHeight, screenHeight } = useTabLayer();
  const isFocused = useIsFocused();

  const density = ui.isLg ? 'md' : ui.density;
  const isXs = ui.isXs;
  const cardColumns = ui.cardColumns;

  const { viewMode, setViewMode } = useLibraryViewMode();
  const [inspectorVisible, setInspectorVisible] = useState(false);
  const [inspectorCollectionId, setInspectorCollectionId] = useState<string | null>(null);
  const [inspectorCollection, setInspectorCollection] = useState<DisplayCollection | null>(null);
  const [inspectorCollectionCopies, setInspectorCollectionCopies] = useState<DisplayCollection[]>([]);
  const [inspectorSelectedCopyId, setInspectorSelectedCopyId] = useState<string | null>(null);
  const [inspectorCollectionBaseId, setInspectorCollectionBaseId] = useState<string | null>(null);
  const [inspectorOrigin, setInspectorOrigin] = useState<{ x: number; y: number } | null>(null);
  const headerOwnerId = 'Tab:Library';
  const globalTopInset = useMemo(
    () => getGlobalTabPreContentInset(contentTopInset, screenHeight),
    [contentTopInset, screenHeight],
  );
  const listHeaderSpacer = useMemo(() => <View style={{ height: globalTopInset }} />, [globalTopInset]);
  const listFooterSpacer = useMemo(() => <View style={{ height: menuCollapsedVisualHeight }} />, [menuCollapsedVisualHeight]);

  const { onPinchStateChange } = usePinchViewMode({
    currentMode: viewMode,
    setMode: (mode) => setViewMode(mode === 'checklist' ? 'list' : mode),
    allowedModes: ['card', 'list'],
  });

  const resolvedActorId = useMemo(() => actorId || user?.actorId || null, [actorId, user?.actorId]);
  const library = useInventoryLibrary(resolvedActorId);
  const loading = library.status === 'loading' && library.collections.length === 0;
  const error = library.error;
  const collections = useMemo(
    () => [...library.collections].sort(compareCollections),
    [library.collections],
  );
  // Refresh on focus regain when data is stale (>30s), after an error, or
  // when the library has never been hydrated. The CollectionItems screen
  // emits a successful-mutation broadcast via the store; we don't subscribe
  // to that bus directly to avoid coupling, but each focus regain checks
  // freshness so counts are never more than a focus cycle out of date.
  useEffect(() => {
    if (!isFocused || !resolvedActorId) return;
    const lastHydrated = library.hydratedAt || 0;
    const stale = !lastHydrated || Date.now() - lastHydrated > 30000;
    if (library.status === 'error' || stale) {
      void library.refresh();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isFocused, resolvedActorId]);

  const hasCollections = collections.length > 0;

  const collectionsChips = useMemo(
    () => [
      {
        key: 'count',
        icon: 'library' as const,
        label: t('library.chip.collections'),
        value: collections.length,
        tone: 'info' as const,
      },
    ],
    [collections.length, t],
  );

  const collectionsHeaderOverlay = useMemo(
    () => <CollectorLayerHeader title="menu.items.Library" header={{ chips: collectionsChips }} />,
    [collectionsChips],
  );

  useHeaderOverlay({ ownerId: headerOwnerId, content: collectionsHeaderOverlay, priority: 20 });

  const resolveCollectionNewState = (row: DisplayCollection) => {
    const incomingNewCount = Number((row as any)?.incomingNewItemsCount ?? 0) || 0;
    const isCollectionNew = String(row?.status ?? '').trim().toUpperCase() === 'NEW';

    return {
      incomingNewCount,
      hasIncomingNewItems: incomingNewCount > 0,
      isCollectionNew,
    };
  };

  const handleOpenItems = (userCollection: DisplayCollection) => {
    const userCollectionId = userCollection.id;
    const collectionId = userCollection.collectionId;
    const collectionName = userCollection.collection?.name;
    const isCollectionNew = String(userCollection?.status ?? '').trim().toUpperCase() === 'NEW';
    const initialOwnedItems = Math.max(0, Math.round(Number(userCollection?.ownedItemsCount ?? 0) || 0));
    const initialTotalItems = Math.max(
      0,
      Math.round(Number(userCollection?.totalItemsCount ?? userCollection?.collection?.totalItems ?? 0) || 0),
    );
    const initialCopiesCount = Math.max(0, Math.round(Number(userCollection?.copiesCount ?? 0) || 0));
    if (!collectionId || !userCollectionId) return;

    router.push({
      pathname: '/CollectionItems',
      params: {
        collectionId,
        collectionName,
        userCollectionId,
        focusNew: isCollectionNew ? '1' : '0',
        initialOwnedItems: String(initialOwnedItems),
        initialTotalItems: String(initialTotalItems),
        initialCopiesCount: String(initialCopiesCount),
      },
    } as any);
  };

  const handleOpenInspector = (userCollection: DisplayCollection, origin?: { x: number; y: number }) => {
    const id = userCollection.id;
    if (!id) return;
    const baseCollectionId = userCollection.collectionId || null;
    if (origin) setInspectorOrigin(origin);
    setInspectorCollection(userCollection);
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
            ? [styles.cardContentSingle, { paddingHorizontal: ui.gutter, gap: ui.sectionGap, paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }]
            : [styles.cardContentContainer, { gap: ui.sectionGap, paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }]
        }
        keyExtractor={(item, index) =>
          String(item.id || index)
        }
        ListHeaderComponent={listHeaderSpacer}
        ListFooterComponent={listFooterSpacer}
        renderItem={({ item: userCollection, index }) => (
          (() => {
            const { incomingNewCount, hasIncomingNewItems, isCollectionNew } = resolveCollectionNewState(userCollection);
            return (
          <StaggeredAppear index={index}>
          <CollectionCard
            id={userCollection.collectionId}
            name={userCollection.name || userCollection.collection?.name || 'Coleccion'}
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
            delayLongPress={180}
          />
          </StaggeredAppear>
            );
          })()
        )}
      />
    );
  };

  const renderListMode = () => (
    <FlatList
      data={collections}
      contentContainerStyle={[styles.listContentContainer, { paddingBottom: Math.max(menuCollapsedVisualHeight + 20, 112) }]}
      keyExtractor={(item, index) => String(item.id || index)}
      ListHeaderComponent={listHeaderSpacer}
      ListFooterComponent={listFooterSpacer}
      renderItem={({ item, index }) => (
        (() => {
          const { incomingNewCount, hasIncomingNewItems, isCollectionNew } = resolveCollectionNewState(item);
          return (
        <StaggeredAppear index={index}>
        <CollectionList
          id={item.collectionId}
          name={item.name || item.collection?.name || 'Coleccion'}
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
          delayLongPress={180}
        />
        </StaggeredAppear>
          );
        })()
      )}
    />
  );

  // Welcome / Welcome+Error / Loading -> patron canonico unificado del ecosistema
  if (loading || error || !hasCollections) {
    return (
      <ApiDataTab
        title="menu.items.Library"
        loading={loading}
        error={error}
        onRefresh={() => library.refresh()}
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
                {viewMode === 'card' ? renderCardMode() : renderListMode()}
              </ViewModeTransition>
            </View>
          </PinchGestureHandler>
        </SafeAreaView>

        <CollectionInspector
          visible={inspectorVisible}
          collection={inspectorCollection}
          userCollectionId={inspectorCollectionId}
          collectionId={inspectorCollectionBaseId}
          copies={inspectorCollectionCopies}
          selectedCopyId={inspectorSelectedCopyId}
          origin={inspectorOrigin}
          onClose={() => {
            setInspectorVisible(false);
            setInspectorOrigin(null);
            setInspectorCollection(null);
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
});
