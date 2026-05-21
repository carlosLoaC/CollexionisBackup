import { inventoryApi, wikiApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ItemVersionCard } from '@/components/features/ItemVersion.card';
import { ItemVersionList } from '@/components/features/ItemVersion.list';
import { ItemVersionInspector } from '@/components/inspectors/ItemVersion.inspector';
import { getFeatureDensity } from '@/components/features/feature-layout';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { applyExternalActivation } from '@/stores/inventory';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { useLocalSearchParams, useRouter, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, GestureResponderEvent, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

function resolveEntityYear(input: any): number | undefined {
  const candidates = [
    input?.Year,
    input?.year,
    input?.Item?.Year,
    input?.item?.year,
    input?.TemplateItem?.Year,
    input?.templateItem?.year,
    input?.Collection?.Year,
    input?.collection?.year,
    input?.Item?.Collection?.Year,
    input?.item?.collection?.year,
  ];

  for (const candidate of candidates) {
    const numeric = Number(candidate);
    if (Number.isFinite(numeric) && numeric > 0) {
      return Math.trunc(numeric);
    }
  }

  return undefined;
}

/**
 * Normaliza una variante (ItemVersion) a la forma PascalCase única que usa
 * todo este componente. Wiki devuelve lowercase por contrato y el endpoint
 * inventory de versions devuelve PascalCase; aquí unificamos para no leer
 * en doble forma en ningún consumidor.
 */
function toPascalVariant(raw: any): any {
  if (!raw || typeof raw !== 'object') return raw;
  const r = raw as Record<string, any>;
  // Si ya es PascalCase, no duplicamos esfuerzo.
  if (r.Id && (r.VersionName !== undefined || r.Name !== undefined || r.ImageUrl !== undefined)) {
    return r;
  }
  const publisher = r.Publisher || r.publisher || {};
  return {
    ...r,
    Id: r.Id ?? r.id,
    ItemId: r.ItemId ?? r.itemId,
    ItemVersionId: r.ItemVersionId ?? r.itemVersionId,
    VersionName: r.VersionName ?? r.versionName,
    Nickname: r.Nickname ?? r.nickname,
    Name: r.Name ?? r.name,
    ImageUrl: r.ImageUrl ?? r.imageUrl,
    PublisherName: r.PublisherName ?? r.publisherName ?? publisher?.Name ?? publisher?.name,
    Rarity: r.Rarity ?? r.rarity,
    Year: r.Year ?? r.year,
  };
}

export default function Screen() {
  const { user, actorId } = useAuth();
  const { preferredCurrency } = useCurrencyRates(user?.authUserId || user?.id || null);
  const router = useRouter();
  const { width } = useWindowDimensions();
  const ui = useCollectorResponsive();
  const density = getFeatureDensity(width);
  const params = useLocalSearchParams<{ itemId?: string; itemName?: string; itemNumber?: string; collectionName?: string; tagName?: string; publisherName?: string; itemYear?: string; versionsCount?: string; collectionId?: string; userCollectionId?: string }>();
  const itemId = String(params?.itemId || '').trim();
  const itemName = String(params?.itemName || '').trim();
  const itemNumber = String(params?.itemNumber || '').trim() || undefined;
  const collectionName = String(params?.collectionName || '').trim();
  const itemTagName = String(params?.tagName || '').trim();
  const itemPublisherName = String(params?.publisherName || '').trim();
  const itemYear = (() => {
    const n = Number(String(params?.itemYear || '').trim());
    return Number.isFinite(n) && n > 0 ? Math.trunc(n) : undefined;
  })();
  const collectionId = String(params?.collectionId || '').trim();
  const userCollectionId = String(params?.userCollectionId || '').trim();
  const versionsCount = Math.max(0, Number(String(params?.versionsCount || '0')) || 0);
  const inItemVersionsMode = itemId.length > 0;
  const actorUserId = actorId || user?.id;
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [variants, setVariants] = useState<any[]>([]);
  const [userCopies, setUserCopies] = useState<any[]>([]);
  const [addingVersionId, setAddingVersionId] = useState<string | null>(null);
  const addLockRef = useRef(false);

  // Visual reinforcement state — mirrors CollectionItems patterns. The NEW
  // aura is derived from server state (copies whose status === 'New', i.e.
  // received from another user/transaction). Only the brief transitioning
  // glow on tap is tracked locally.
  const [transitioningVersionIds, setTransitioningVersionIds] = useState<Set<string>>(new Set());

  // Long-press inspector state (mirrors CollectionItems pattern).
  const [inspectorVisible, setInspectorVisible] = useState(false);
  const [inspectorOrigin, setInspectorOrigin] = useState<{ x: number; y: number } | null>(null);
  const [inspectorItem, setInspectorItem] = useState<any>(null);
  const [inspectorCopies, setInspectorCopies] = useState<any[]>([]);
  const [inspectorCopyId, setInspectorCopyId] = useState<string | null>(null);
  const [inspectorTargetId, setInspectorTargetId] = useState<string | undefined>(undefined);

  // Grid metrics for 2-column card layout (matches CollectionItems pattern).
  // Variants vive dentro de <ApiDataTab>, que ya inyecta su propio
  // `horizontalPadding` en el ScrollView. Por eso el grid NO debe añadir
  // padding adicional, y el cálculo de cardWidth descuenta el padding
  // efectivo del padre para que entren 2 cards por fila exactas.
  const gridMetrics = useMemo(() => {
    const apiDataTabUiScale = Math.max(0.88, Math.min(1.24, ui.width / 390));
    const apiDataTabPadding = Math.round(Math.max(12, Math.min(22, 16 * apiDataTabUiScale)));
    const gridGap = ui.isXs ? 8 : ui.rowGap;
    const innerWidth = Math.max(0, ui.width - apiDataTabPadding * 2);
    const gridCardWidth = Math.floor((innerWidth - gridGap) / 2);
    const gridImageHeight = Math.round(gridCardWidth * (150 / 160));
    return { gridGap, gridPadding: 0, gridCardWidth, gridImageHeight };
  }, [ui.isXs, ui.rowGap, ui.width]);

  const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
    if (!inItemVersionsMode && !actorUserId) {
      setLoading(false);
      return;
    }
    try {
      if (mode === 'initial') setLoading(true); else setRefreshing(true);
      setError(null);
      if (inItemVersionsMode) {
        const [rawVersions, rawCopies] = await Promise.all([
          localFirst<any>({
            key: `@wiki/itemVersions:${itemId}:80`,
            fetcher: () => wikiApi.getItemVersions({ itemId, page: 1, limit: 80 }),
            staleMs: 30 * 60_000,
            force: mode === 'refresh',
          }).catch(() => ({ items: [] })),
          actorUserId
            ? localFirst<any[]>({
                key: `@inventory/userItemsForItem:${actorUserId}:${itemId}`,
                fetcher: () => inventoryApi.getUserItemsForItem(itemId) as Promise<any[]>,
                staleMs: 10 * 60_000,
                force: mode === 'refresh',
              }).catch(() => [])
            : Promise.resolve([]),
        ]);
        const list = Array.isArray((rawVersions as any)?.items) ? (rawVersions as any).items : (Array.isArray(rawVersions) ? rawVersions : []);
        // Wiki devuelve lowercase por contrato; el componente trabaja siempre
        // en PascalCase (contrato inventory). Normalizamos en el boundary para
        // tener una única forma de leer en todo el árbol.
        setVariants(list.map(toPascalVariant));
        setUserCopies(Array.isArray(rawCopies) ? rawCopies : []);
      } else {
        if (!actorUserId) {
          setVariants([]);
          return;
        }
        const raw = await localFirst<any>({
          key: `@inventory/userItemVersions:${actorUserId}`,
          fetcher: () => inventoryApi.getUserItemVersions(actorUserId),
          staleMs: 10 * 60_000,
          force: mode === 'refresh',
        }).catch(() => []);
        const list = Array.isArray(raw) ? raw : (Array.isArray((raw as any)?.items) ? (raw as any).items : []);
        setVariants(list.map(toPascalVariant));
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar variantes');
    } finally {
      if (mode === 'initial') setLoading(false);
      setRefreshing(false);
    }
  }, [actorUserId, inItemVersionsMode, itemId]);

  useEffect(() => {
    void load('initial');
  }, [load]);

  // Explicit back-to-items: Expo Router's <Tabs> doesn't preserve a real
  // per-tab push history, so router.back() can land on Collections instead
  // of CollectionItems. We force the route back to the items list when we
  // came from a known collection context.
  const goBackToItems = useCallback(() => {
    if (collectionId) {
      router.replace({
        pathname: '/CollectionItems',
        params: {
          collectionId,
          collectionName,
          ...(userCollectionId ? { userCollectionId } : {}),
        },
      } as any);
      return true;
    }
    router.back();
    return true;
  }, [collectionId, collectionName, router, userCollectionId]);

  // Hardware back: route to items, not the previous tab root.
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener('hardwareBackPress', () => goBackToItems());
      return () => sub.remove();
    }, [goBackToItems]),
  );
  const handleSelectVersion = useCallback(async (variant: any, fallbackId: string) => {
    if (!inItemVersionsMode || !itemId) return;
    if (addLockRef.current) return;
    const selectedVersionId = String(variant?.Id || fallbackId || '').trim();
    if (!selectedVersionId) return;

    // Optimistic visual feedback — same pattern Item.card uses on CollectionItems.
    // NOTE: NEW aura is reserved for copies received from another user/transaction
    // (status === 'New' on server). A manual add must NOT trigger the aura.
    setError(null);
    setAddingVersionId(selectedVersionId);
    setTransitioningVersionIds((prev) => {
      const next = new Set(prev);
      next.add(selectedVersionId);
      return next;
    });

    // Optimistically attach a placeholder copy so the count overlay updates
    // on the card before the network round-trip resolves.
    const optimisticCopyId = `optimistic-${selectedVersionId}-${Date.now()}`;
    setUserCopies((prev) => [
      ...prev,
      { Id: optimisticCopyId, ItemVersionId: selectedVersionId, Status: 'Active', __optimistic: true },
    ]);

    try {
      addLockRef.current = true;

      // Resolution order for the unified UserItem model:
      //   1) NEW copy (received via transfer / transaction): activate + bind
      //      to this UserCollection and classify into the chosen variant in
      //      a single PATCH. NEW copies float across sibling UCs of the same
      //      template until activated.
      //   2) Unclassified active copy: assign the variant to it.
      //   3) Else: create a fresh copy.
      // IMPORTANT: filter by itemId — `GET /user-items` returns the whole
      // inventory, so we must restrict to copies of the current catalog item.
      const sameItemCopies = userCopies.filter(
        (c: any) => String(c?.ItemId || '').trim() === String(itemId),
      );
      const newCopy = sameItemCopies.find(
        (c: any) => c?.Status === 'New' || c?.Status === 'Unclassified',
      );
      const unclassified = sameItemCopies.find(
        (c: any) => !c?.ItemVersionId && c?.Status !== 'New',
      );

      let realCopy: any = null;
      if (newCopy?.Id) {
        realCopy = await inventoryApi.updateInventoryItem(String(newCopy.Id), {
          Status: 'Active',
          ItemVersionId: selectedVersionId,
          ...(userCollectionId ? { UserCollectionId: String(userCollectionId) } : {}),
        });
        // Reconcile the inventory store across slices: drop the floating
        // NEW marker from sibling UCs and bind the copy to this UC. Pure
        // local — no extra network round-trip.
        if (collectionId) {
          applyExternalActivation(
            { collectionId: String(collectionId), userCollectionId: userCollectionId || null },
            String(itemId),
            String(newCopy.Id),
          );
        }
      } else if (unclassified?.Id) {
        realCopy = await inventoryApi.assignUserItemVersion(String(unclassified.Id), selectedVersionId);
      } else {
        realCopy = await inventoryApi.addItemToInventory({
          itemId,
          itemVersionId: selectedVersionId,
          userCollectionId: userCollectionId || undefined,
          status: 'Active',
          currency: preferredCurrency,
        }, { lite: true });
      }

      // Replace the optimistic placeholder with the real DisplayItem so the
      // count remains correct without flicker (no full tab refresh needed).
      setUserCopies((prev) => {
        const filtered = prev.filter((c: any) => c?.Id !== optimisticCopyId);
        if (realCopy?.Id) {
          const realId = String(realCopy.Id);
          const dedup = filtered.filter((c: any) => String(c?.Id) !== realId);
          return [...dedup, realCopy];
        }
        return [...filtered, { Id: optimisticCopyId, ItemVersionId: selectedVersionId, Status: 'Active' }];
      });

      // Notify other tabs in the background — they will refetch on focus.
      // Do NOT trigger a local refresh here: it would unmount the grid into
      // the welcome/loading state and disrupt the just-shown feedback.
      emitInventoryRefresh('items');
      emitInventoryRefresh('collections');
      emitInventoryRefresh('wishlist');
    } catch (e) {
      // Roll back the optimistic copy on failure.
      setUserCopies((prev) => prev.filter((c: any) => c?.Id !== optimisticCopyId));
      const msg = e instanceof Error ? e.message : 'No se pudo agregar esta versión al inventario';
      setError(msg);
    } finally {
      addLockRef.current = false;
      setAddingVersionId(null);
      // Brief transitioning glow, then settle.
      setTimeout(() => {
        setTransitioningVersionIds((prev) => {
          const next = new Set(prev);
          next.delete(selectedVersionId);
          return next;
        });
      }, 520);
    }
  }, [collectionId, inItemVersionsMode, itemId, userCollectionId, userCopies]);

  const handleOpenVersionInspector = useCallback(
    (variant: any, versionId: string, event: GestureResponderEvent) => {
      const versionName = String(
        variant?.VersionName
        || variant?.Nickname
        || variant?.Name
        || 'Version',
      ).trim();
      const imageUrl = variant?.ImageUrl || undefined;
      const publisherName = variant?.PublisherName || itemPublisherName || undefined;
      const year = resolveEntityYear(variant) ?? itemYear;

      // Build a synthetic Item-shaped object so the inspector can render
      // version metadata using the same UI it uses for items.
      const synthetic = {
        id: versionId,
        itemId,
        name: itemName || 'Item',
        number: itemNumber,
        imageUrl,
        collectionName: collectionName || undefined,
        tagName: itemTagName || undefined,
        publisherName,
        year,
        rarity: variant?.Rarity,
        versionName,
      };

      const versionCopies = userCopies.filter((c: any) => String(c?.ItemVersionId || '').trim() === versionId);

      setInspectorItem(synthetic);
      setInspectorOrigin({
        x: event.nativeEvent.pageX,
        y: event.nativeEvent.pageY,
      });
      setInspectorCopies(versionCopies);
      // Inspector sorts copies internally (oldest first); pass null so it
      // opens on the oldest, not whatever happens to be at index 0 of the
      // unsorted bucket.
      setInspectorCopyId(null);
      setInspectorTargetId(versionId);
      setInspectorVisible(true);
    },
    [collectionName, itemId, itemName, itemNumber, itemPublisherName, itemTagName, itemYear, userCopies],
  );

  const closeInspector = useCallback(() => {
    setInspectorVisible(false);
    setInspectorOrigin(null);
    setInspectorItem(null);
    setInspectorCopies([]);
    setInspectorCopyId(null);
    setInspectorTargetId(undefined);
  }, []);

  const resolvedTitle = inItemVersionsMode && itemName ? itemName : 'menu.items.Variants';
  // Header stays clean: only collection (subtitle) + item name (title). No counter chips.
  const versionsHeader = undefined;

  const renderCardGrid = () => {
    const { gridGap, gridPadding, gridCardWidth, gridImageHeight } = gridMetrics;

    // Map versionId -> count of user copies classified to that version
    const ownedByVersion = new Map<string, number>();
    // versions whose latest copy came in with status 'New' (transfer / transaction)
    // OR 'Unclassified' (governance approved a new variant and the user must
    // pick the right one). Both should pulse the aura to nudge the action.
    const newByVersion = new Set<string>();
    // Copies of THIS item that currently lack a versionId — surfaced via a
    // banner so the user knows there's something to reclassify even when no
    // specific variant is highlighted.
    let unclassifiedCount = 0;
    for (const copy of userCopies) {
      // Defensive: GET /user-items currently ignores ?itemId and returns the
      // whole inventory. Restrict to copies of the current catalog item so the
      // counters and aura don't leak from other items.
      const cItemId = String(copy?.ItemId || '').trim();
      if (cItemId && cItemId !== String(itemId)) continue;
      const ver = copy?.ItemVersionId;
      const status = String(copy?.Status || '').toLowerCase();
      if (ver) {
        const verId = String(ver);
        ownedByVersion.set(verId, (ownedByVersion.get(verId) || 0) + 1);
        if (status === 'new' || status === 'unclassified') {
          newByVersion.add(verId);
        }
      } else if (status === 'unclassified' || status === 'active' || status === 'new') {
        // Pre-version copies (legacy or freshly flagged) waiting to be classified.
        unclassifiedCount += 1;
      }
    }

    return (
      <View>
        {unclassifiedCount > 0 ? (
          <View style={[styles.reclassifyBanner, { marginHorizontal: gridPadding }]}>
            <Text style={styles.reclassifyBannerText}>
              {/* TODO i18n: keys variants.reclassify.banner.one|other */}
              {unclassifiedCount === 1
                ? 'Tienes 1 copia por clasificar. Toca la variante correcta para asignarla.'
                : `Tienes ${unclassifiedCount} copias por clasificar. Toca la variante correcta para asignarlas.`}
            </Text>
          </View>
        ) : null}
        <View style={[styles.cardGrid, { gap: gridGap, paddingHorizontal: gridPadding }]}>
        {variants.slice(0, 80).map((variant, index) => {
          const id = String(variant?.Id || variant?.ItemVersionId || `var-${index}`);
          const versionName = String(
            variant?.VersionName
            || variant?.Nickname
            || variant?.Name
            || `Version ${index + 1}`,
          );
          const versionCode = variant?.VersionCode;
          const imageUrl = variant?.ImageUrl;
          const publisherName = variant?.PublisherName;
          const year = resolveEntityYear(variant);
          const condition = variant?.Condition;
          const rarity = variant?.Rarity;
          const isAdding = addingVersionId === id;
          const ownedCount = ownedByVersion.get(id) || 0;
          const isOwned = ownedCount > 0;
          const isFresh = newByVersion.has(id);
          const isTransitioning = isAdding || transitioningVersionIds.has(id);

          return (
            <View key={id} style={styles.cardWrap}>
              <ItemVersionCard
                id={id}
                versionLabel={versionName}
                name={itemName || 'Item'}
                number={itemNumber}
                imageUrl={imageUrl || undefined}
                collectionName={collectionName || undefined}
                tagName={itemTagName || undefined}
                manufacturer={publisherName || itemPublisherName || undefined}
                year={year ?? itemYear}
                condition={condition}
                rarity={rarity}
                owned={isOwned || isAdding}
                copiesCount={ownedCount}
                isNew={isFresh}
                isTransitioning={isTransitioning}
                size="compact"
                cardWidthOverride={gridCardWidth}
                imageHeightOverride={gridImageHeight}
                onSelect={addingVersionId ? undefined : () => void handleSelectVersion(variant, id)}
                onLongPress={(event) => handleOpenVersionInspector(variant, id, event)}
                delayLongPress={180}
              />
            </View>
          );
        })}
      </View>
      </View>
    );
  };

  const renderListEntries = () => (
    <>
      {variants.slice(0, 80).map((variant, index) => {
        const id = String(variant?.Id || variant?.ItemVersionId || `var-${index}`);
        const versionName = String(
          variant?.VersionName
          || variant?.Nickname
          || variant?.Name
          || `Version ${index + 1}`,
        );
        const versionCode = variant?.VersionCode;
        const imageUrl = variant?.ImageUrl;
        const publisherName = variant?.PublisherName;
        const year = resolveEntityYear(variant);
        const condition = variant?.Condition;
        const rarity = variant?.Rarity;
        const fallbackCollection = variant?.CollectionName;
        const collectionLabel = versionCode ? `Version ${versionCode}` : (collectionName || fallbackCollection || 'Coleccion');

        return (
          <View key={id} style={styles.listEntryWrap}>
            <ItemVersionList
              id={id}
              name={versionName}
              versionCode={versionCode}
              imageUrl={imageUrl}
              collectionName={collectionLabel}
              manufacturer={publisherName}
              year={year}
              condition={condition}
              rarity={rarity}
              density={density}
              userStatus="OWNED"
              onSelect={addingVersionId ? undefined : () => void handleSelectVersion(variant, id)}
            />
          </View>
        );
      })}
    </>
  );

  return (
    <ApiDataTab
      title={resolvedTitle}
      subtitle={inItemVersionsMode && collectionName ? collectionName : undefined}
      header={versionsHeader}
      loading={loading}
      refreshing={refreshing}
      error={error}
      onRefresh={() => void load('refresh')}
    >
      {inItemVersionsMode ? renderCardGrid() : renderListEntries()}
      <ItemVersionInspector
        visible={inspectorVisible}
        origin={inspectorOrigin}
        item={inspectorItem}
        copies={inspectorCopies}
        selectedCopyId={inspectorCopyId}
        collectionName={collectionName || undefined}
        wishlistTargetId={inspectorTargetId}
        wishlistTargetType="itemVersion"
        onCopyDeleted={(deletedId) => {
          // Instant local removal — same UX as additions: no flicker, no full
          // re-fetch wait. The inspector still emits inventory refresh for
          // sibling tabs, but THIS grid updates immediately from local state.
          setUserCopies((prev) => prev.filter((c: any) => String(c?.Id || '') !== String(deletedId)));
        }}
        onClose={closeInspector}
      />
    </ApiDataTab>
  );
}

const styles = StyleSheet.create({
  cardGrid: { flexDirection: 'row', flexWrap: 'wrap' },
  cardWrap: { },
  listEntryWrap: { marginBottom: 4 },
  reclassifyBanner: {
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 10,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 184, 0, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 184, 0, 0.45)',
  },
  reclassifyBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#A05E00',
  },
});
