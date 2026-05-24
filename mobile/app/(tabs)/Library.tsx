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
import { enqueueUpdateUserCollection, useInventoryLibrary } from '@/stores/inventory';
import type { DisplayCollection } from '@collexionis/lib/models';
import { useIsFocused } from '@react-navigation/native';
import { ContentTransition } from '@/components/ui/ContentTransition';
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
  const leftName = String(left.Collection?.Name || '').trim();
  const rightName = String(right.Collection?.Name || '').trim();
  const byName = collectionCollator.compare(leftName, rightName);
  if (byName !== 0) return byName;

  const leftNick = String(left.Nickname || '').trim();
  const rightNick = String(right.Nickname || '').trim();
  const byNickname = collectionCollator.compare(leftNick, rightNick);
  if (byNickname !== 0) return byNickname;

  const leftCreatedAt = Date.parse(String(left.CreatedAt || '')) || 0;
  const rightCreatedAt = Date.parse(String(right.CreatedAt || '')) || 0;
  if (leftCreatedAt !== rightCreatedAt) return leftCreatedAt - rightCreatedAt;

  return collectionCollator.compare(String(left.Id || ''), String(right.Id || ''));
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
  // `library.refresh` is a stable closure over `actorId`; intentionally
  // omitted from deps so re-fetch is driven by focus + actor only.
  const refreshLibrary = library.refresh;
  // Re-fetch only on focus regain when data is stale or has never been
  // hydrated. Do NOT key on `library.status` — if the fetch fails and we
  // land on 'error', re-running this effect would auto-refresh forever
  // (error → refresh → error → ...). User retries via the inline button.
  useEffect(() => {
    if (!isFocused || !resolvedActorId) return;
    const lastHydrated = library.hydratedAt || 0;
    const stale = !lastHydrated || Date.now() - lastHydrated > 30000;
    if (stale) {
      void refreshLibrary();
    }
  }, [isFocused, resolvedActorId, library.hydratedAt, refreshLibrary]);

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

  useHeaderOverlay({ ownerId: headerOwnerId, content: collectionsHeaderOverlay, priority: 10 });

  const resolveCollectionNewState = (row: DisplayCollection) => {
    const incomingNewCount = Number(row?.IncomingNewItemsCount ?? 0) || 0;
    const isCollectionNew = String(row?.Status ?? '').trim().toUpperCase() === 'NEW';
    return {
      hasIncomingNewItems: incomingNewCount > 0,
      isCollectionNew,
    };
  };

  const handleOpenItems = (userCollection: DisplayCollection) => {
    const userCollectionId = userCollection.Id;
    const collectionId = userCollection.CollectionId;
    const collectionName = userCollection.Collection?.Name;
    const isCollectionNew = String(userCollection?.Status ?? '').trim().toUpperCase() === 'NEW';
    const initialOwnedItems = Math.max(0, Math.round(Number(userCollection?.OwnedItemsCount ?? 0) || 0));
    const initialTotalItems = Math.max(
      0,
      Math.round(Number(userCollection?.TotalItemsCount ?? userCollection?.Collection?.TotalItems ?? 0) || 0),
    );
    const initialCopiesCount = Math.max(0, Math.round(Number(userCollection?.CopiesCount ?? 0) || 0));
    if (!collectionId || !userCollectionId) return;

    // Ack NEW collection on first open: transitions Status NEW→Active server-side
    // and clears the border highlight optimistically. The visual hint is
    // single-use — it must vanish once the collector has acknowledged it.
    if (isCollectionNew) {
      enqueueUpdateUserCollection(
        { collectionId, userCollectionId },
        { Status: 'Active' },
      );
    }

    router.push({
      pathname: '/CollectionItems',
      params: {
        collectionId,
        collectionName: collectionName ?? '',
        userCollectionId,
        focusNew: isCollectionNew ? '1' : '0',
        initialOwnedItems: String(initialOwnedItems),
        initialTotalItems: String(initialTotalItems),
        initialCopiesCount: String(initialCopiesCount),
      },
    });
  };

  const handleOpenInspector = (userCollection: DisplayCollection, origin?: { x: number; y: number }) => {
    const id = userCollection.Id;
    if (!id) return;
    const baseCollectionId = userCollection.CollectionId || null;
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
          String(item.Id || index)
        }
        ListHeaderComponent={listHeaderSpacer}
        ListFooterComponent={listFooterSpacer}
        renderItem={({ item: userCollection, index }) => (
          (() => {
            const { hasIncomingNewItems, isCollectionNew } = resolveCollectionNewState(userCollection);
            return (
          <StaggeredAppear index={index}>
          <CollectionCard
            id={userCollection.CollectionId}
            name={userCollection.Collection?.Name || t('library.fallbackName')}
            tagName={(userCollection.TagName || userCollection.CollectionTagName) ?? undefined}
            nickname={userCollection.Nickname ?? undefined}
            imageUrl={(userCollection.InventoryPrimaryImageUrl || userCollection.Collection?.PrimaryImageUrl || userCollection.Collection?.ImageUrl) ?? undefined}
            manufacturer={(userCollection.PublisherName || userCollection.Collection?.PublisherName) ?? undefined}
            copiesCount={userCollection.CopiesCount ?? 0}
            itemsCount={userCollection.TotalItemsCount ?? userCollection.Collection?.TotalItems}
            ownedItemsCount={userCollection.OwnedItemsCount || 0}
            missingItemsCount={userCollection.MissingItemsCount}
            completionPercentage={userCollection.CompletionPercentage ?? 0}
            year={userCollection.Collection?.Year}
            isNew={hasIncomingNewItems}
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
      keyExtractor={(item, index) => String(item.Id || index)}
      ListHeaderComponent={listHeaderSpacer}
      ListFooterComponent={listFooterSpacer}
      renderItem={({ item, index }) => (
        (() => {
          const { hasIncomingNewItems, isCollectionNew } = resolveCollectionNewState(item);
          return (
        <StaggeredAppear index={index}>
        <CollectionList
          id={item.CollectionId}
          name={item.Collection?.Name || t('library.fallbackName')}
          tagName={(item.TagName || item.CollectionTagName) ?? undefined}
          nickname={item.Nickname ?? undefined}
          imageUrl={(item.InventoryPrimaryImageUrl || item.Collection?.PrimaryImageUrl || item.Collection?.ImageUrl) ?? undefined}
          manufacturer={(item.PublisherName || item.Collection?.PublisherName) ?? undefined}
          copiesCount={item.CopiesCount ?? 0}
          ownedItemsCount={item.OwnedItemsCount || 0}
          missingItemsCount={item.MissingItemsCount}
          totalItemsCount={item.TotalItemsCount ?? item.Collection?.TotalItems}
          completionPercentage={item.CompletionPercentage ?? 0}
          year={item.Collection?.Year}
          isNew={hasIncomingNewItems}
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

  // Welcome / Welcome+Error / Loading -> renderizamos DENTRO del mismo
  // TabScreen para que el shell padre nunca se reemplace. Esto elimina el
  // remount de la lista y el parpadeo al volver atras desde CollectionItems.
  const showEmptyShell = error || !hasCollections;
  void loading;

  return (
    <TabScreen respectLayerSpacing={false}>
      <View style={styles.container}>
        <SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
          <ContentTransition loading={loading && !hasCollections && !error} style={styles.gestureRoot}>
            {showEmptyShell ? (
              <ApiDataTab
                title="menu.items.Library"
                error={error}
                onRefresh={() => library.refresh()}
              >
                {/* empty -> ApiDataTab renders TabWelcome automatically */}
              </ApiDataTab>
            ) : (
              <PinchGestureHandler onHandlerStateChange={onPinchStateChange}>
                <View collapsable={false} style={styles.gestureRoot}>
                  <ViewModeTransition mode={viewMode} style={styles.gestureRoot}>
                    {viewMode === 'card' ? renderCardMode() : renderListMode()}
                  </ViewModeTransition>
                </View>
              </PinchGestureHandler>
            )}
          </ContentTransition>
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
});
