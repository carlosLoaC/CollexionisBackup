/**
 * React hooks for consuming the inventory store.
 *
 * Components rely on `useSyncExternalStore` to subscribe efficiently. Each
 * hook returns a fresh selector value per global revision tick; downstream
 * `useMemo` / `React.memo` boundaries control re-render granularity.
 *
 * Important: hooks NEVER subscribe to the legacy `inventory-refresh` event
 * bus for the scopes they own. Cross-tab fan-out goes outward only.
 */

import { useEffect, useMemo, useSyncExternalStore } from 'react';

import {
  bootstrapInventoryStore,
  getCollectionSlice,
  getState,
  hasPendingMutationsForScope,
  hydrateCollection,
  hydrateLibrary,
  subscribe,
} from './store';
import type { CollectionView, LibraryView } from './types';
import { makeCollectionScopeKey } from './types';

let bootstrapped = false;
function ensureBootstrap(): void {
  if (bootstrapped) return;
  bootstrapped = true;
  void bootstrapInventoryStore();
}

function useStoreRevision(): number {
  return useSyncExternalStore(
    subscribe,
    () => getState().revision,
    () => getState().revision,
  );
}

/**
 * Library hook: hydrates exactly once per authenticated actor, then returns
 * the cached list. Pull-to-refresh consumers can call the returned `refresh`
 * to bypass the cache.
 */
export function useInventoryLibrary(actorId: string | null | undefined): LibraryView & {
  refresh: () => Promise<void>;
} {
  ensureBootstrap();
  useStoreRevision();
  const lib = getState().library;

  useEffect(() => {
    if (!actorId) return;
    void hydrateLibrary(actorId);
  }, [actorId]);

  return useMemo<LibraryView & { refresh: () => Promise<void> }>(
    () => ({
      status: lib.status,
      error: lib.error,
      collections: lib.collections,
      hydratedAt: lib.hydratedAt,
      revision: lib.revision,
      refresh: () => hydrateLibrary(actorId, { force: true }),
    }),
    [actorId, lib.collections, lib.error, lib.hydratedAt, lib.revision, lib.status],
  );
}

/**
 * Collection scope hook: returns the local-first view of a single open
 * collection. Hydrates once per scope; subsequent navigations to the same
 * scope return cached state instantly. Mutations flow back through the
 * `enqueue*` helpers (imported separately from `./store`) and the worker
 * reconciles silently.
 */
export function useInventoryCollection(
  collectionId: string | null | undefined,
  userCollectionId: string | null | undefined,
  actorId: string | null | undefined,
): CollectionView & { refresh: () => Promise<void> } {
  ensureBootstrap();
  useStoreRevision();

  const scopeKey = useMemo(
    () =>
      collectionId
        ? makeCollectionScopeKey(String(collectionId), userCollectionId || null)
        : '',
    [collectionId, userCollectionId],
  );

  useEffect(() => {
    if (!collectionId || !actorId) return;
    void hydrateCollection(
      { collectionId: String(collectionId), userCollectionId: userCollectionId || null },
      actorId,
    );
  }, [collectionId, userCollectionId, actorId]);

  const slice = collectionId ? getCollectionSlice(String(collectionId), userCollectionId) : undefined;

  const view = useMemo<CollectionView>(() => {
    if (!slice) {
      return {
        status: 'cold',
        error: null,
        hydrationKey: scopeKey,
        collection: null,
        userCollectionSnapshot: null,
        items: [],
        copiesByItemId: new Map(),
        ownedItemIds: new Set(),
        wishlistItemIds: new Set(),
        newItemIds: new Set(),
        hasPendingMutations: false,
        revision: 0,
      };
    }
    // The store mutates these Map/Set instances in place for efficiency
    // (and broadcasts via slice.revision). React's reference-equality checks
    // (useMemo deps, FlatList extraData, React.memo) would otherwise miss
    // those changes and freeze the UI. Cloning once per revision tick gives
    // every downstream `useMemo` / `extraData` a fresh reference whenever
    // the underlying data actually changed, so badges, counters and lists
    // update instantly on every optimistic add/remove/update.
    return {
      status: slice.status,
      error: slice.error,
      hydrationKey: slice.scopeKey,
      collection: slice.collection,
      userCollectionSnapshot: slice.userCollectionSnapshot,
      items: slice.items,
      copiesByItemId: new Map(slice.copiesByItemId),
      ownedItemIds: new Set(slice.ownedItemIds),
      wishlistItemIds: new Set(slice.wishlistItemIds),
      newItemIds: new Set(slice.newItemIds),
      hasPendingMutations: hasPendingMutationsForScope(slice.scopeKey),
      revision: slice.revision,
    };
  }, [scopeKey, slice, slice?.revision]);

  return useMemo(
    () => ({
      ...view,
      refresh: () =>
        collectionId
          ? hydrateCollection(
              {
                collectionId: String(collectionId),
                userCollectionId: userCollectionId || null,
              },
              actorId,
              { force: true },
            )
          : Promise.resolve(),
    }),
    [actorId, collectionId, userCollectionId, view],
  );
}
