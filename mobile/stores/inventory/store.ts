/**
 * Inventory store core: in-memory state + mutation queue + pub/sub.
 *
 * This module is framework-agnostic; React hooks live in `./hooks.ts` and
 * subscribe via `useSyncExternalStore` against `subscribe()` + `getState()`.
 *
 * Threading model: the store is mutated from a single JS thread (React Native
 * runtime); locking is therefore unnecessary. Concurrency safety against the
 * sync worker is achieved with a `syncing` flag and per-mutation `attempts`.
 */

import { inventoryApi, wikiApi } from '@collexionis/lib';
import type { DisplayItem } from '@collexionis/lib/models';

import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';

import {
  loadPersistedQueue,
  persistQueue,
  loadPersistedLibrary,
  persistLibrary,
  loadPersistedCollection,
  persistCollection,
} from './persistence';
import type {
  CollectionScopeKey,
  CollectionSlice,
  HydrationStatus,
  LibrarySlice,
  Mutation,
  AddCopyMutation,
  ActivateNewCopyMutation,
  UpdateCopyMutation,
  RemoveCopyMutation,
  UpdateUserCollectionMutation,
} from './types';
import { makeCollectionScopeKey } from './types';

// ─── Internal state ────────────────────────────────────────────────────────

interface InternalState {
  library: LibrarySlice;
  collections: Map<CollectionScopeKey, CollectionSlice>;
  queue: Mutation[];
  syncing: boolean;
  /** Global revision; bumped on every mutation. Drives shallow subscribers. */
  revision: number;
}

const NETWORK_TIMEOUT_MS = 12000;
const SYNC_DEBOUNCE_MS = 600;
const MAX_ATTEMPTS = 6;

// Plan Maestro 2026 §3.5 — local-first staleness thresholds.
// Pasada esta ventana, la próxima hydración hace pull al server. Antes,
// el snapshot persistido se considera autoritativo y no se hace red.
const LIBRARY_STALE_THRESHOLD_MS = 24 * 60 * 60_000; // 24 h
const COLLECTION_STALE_THRESHOLD_MS = 24 * 60 * 60_000; // 24 h
const SNAPSHOT_PERSIST_DEBOUNCE_MS = 400;

const state: InternalState = {
  library: {
    collections: [],
    status: 'cold',
    error: null,
    hydratedAt: 0,
    revision: 0,
  },
  collections: new Map(),
  queue: [],
  syncing: false,
  revision: 0,
};

const subscribers = new Set<() => void>();
let syncTimer: ReturnType<typeof setTimeout> | null = null;
let queuePersistTimer: ReturnType<typeof setTimeout> | null = null;
let bootstrapPromise: Promise<void> | null = null;
let bootstrappedActorId: string | null = null;
let libraryPersistTimer: ReturnType<typeof setTimeout> | null = null;
let libraryInFlight: Promise<void> | null = null;
const collectionPersistTimers = new Map<string, ReturnType<typeof setTimeout>>();

function notify(): void {
  state.revision += 1;
  subscribers.forEach((listener) => {
    try {
      listener();
    } catch {
      // Subscribers must not break each other.
    }
  });
  // Plan Maestro 2026 §3.5 — local-first: any state change that survived
  // notify() should also flow to disk so cold-start sees the latest user
  // intent. Debounce inside the schedulers collapses bursts.
  if (bootstrappedActorId) {
    if (state.library.hydratedAt > 0) schedulePersistLibrary();
    state.collections.forEach((slice) => {
      if (slice.hydratedAt > 0) schedulePersistCollection(slice);
    });
  }
}

function schedulePersist(): void {
  if (queuePersistTimer) clearTimeout(queuePersistTimer);
  queuePersistTimer = setTimeout(() => {
    queuePersistTimer = null;
    void persistQueue(state.queue);
  }, 250);
}

// ─── Snapshot persistence (Plan Maestro 2026 §3.5) ─────────────────────────

function schedulePersistLibrary(): void {
  if (!bootstrappedActorId) return;
  if (libraryPersistTimer) clearTimeout(libraryPersistTimer);
  const actorId = bootstrappedActorId;
  libraryPersistTimer = setTimeout(() => {
    libraryPersistTimer = null;
    void persistLibrary(actorId, {
      collections: state.library.collections as unknown[],
      hydratedAt: state.library.hydratedAt,
    });
  }, SNAPSHOT_PERSIST_DEBOUNCE_MS);
}

function schedulePersistCollection(slice: CollectionSlice): void {
  if (!bootstrappedActorId) return;
  const actorId = bootstrappedActorId;
  const scopeKey = slice.scopeKey;
  const existing = collectionPersistTimers.get(scopeKey);
  if (existing) clearTimeout(existing);
  const timer = setTimeout(() => {
    collectionPersistTimers.delete(scopeKey);
    const copiesByItem: Record<string, unknown[]> = {};
    slice.copiesByItemId.forEach((copies, itemId) => {
      copiesByItem[itemId] = copies as unknown[];
    });
    void persistCollection(actorId, scopeKey, {
      collectionId: slice.collectionId,
      userCollectionId: slice.userCollectionId,
      collection: slice.collection,
      userCollectionSnapshot: slice.userCollectionSnapshot,
      items: slice.items as unknown[],
      copiesByItem,
      ownedItemIds: Array.from(slice.ownedItemIds),
      wishlistItemIds: Array.from(slice.wishlistItemIds),
      newItemIds: Array.from(slice.newItemIds),
      hydratedAt: slice.hydratedAt,
    });
  }, SNAPSHOT_PERSIST_DEBOUNCE_MS);
  collectionPersistTimers.set(scopeKey, timer);
}

function isLibraryFresh(): boolean {
  return (
    state.library.status === 'ready' &&
    state.library.hydratedAt > 0 &&
    Date.now() - state.library.hydratedAt < LIBRARY_STALE_THRESHOLD_MS
  );
}

function isCollectionFresh(slice: CollectionSlice): boolean {
  return (
    slice.status === 'ready' &&
    slice.hydratedAt > 0 &&
    Date.now() - slice.hydratedAt < COLLECTION_STALE_THRESHOLD_MS
  );
}

function scheduleSync(): void {
  if (syncTimer) clearTimeout(syncTimer);
  syncTimer = setTimeout(() => {
    syncTimer = null;
    void drainQueue();
  }, SYNC_DEBOUNCE_MS);
}

async function withTimeout<T>(promise: Promise<T>, label: string): Promise<T> {
  let timeoutId: ReturnType<typeof setTimeout> | null = null;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timeoutId = setTimeout(() => reject(new Error(`${label} timeout`)), NETWORK_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timeoutId) clearTimeout(timeoutId);
  }
}

function mapInventoryCopy(copy: any): DisplayItem {
  return copy as DisplayItem;
}

function isFreshCopyStatus(status: unknown): boolean {
  const normalized = String(status || '').trim().toUpperCase();
  return normalized === 'NEW' || normalized === 'UNCLASSIFIED';
}

function ensureCollectionSlice(
  collectionId: string,
  userCollectionId: string | null,
): CollectionSlice {
  const scopeKey = makeCollectionScopeKey(collectionId, userCollectionId);
  const existing = state.collections.get(scopeKey);
  if (existing) return existing;
  const slice: CollectionSlice = {
    scopeKey,
    collectionId,
    userCollectionId,
    collection: null,
    userCollectionSnapshot: null,
    items: [],
    copiesByItemId: new Map(),
    ownedItemIds: new Set(),
    wishlistItemIds: new Set(),
    newItemIds: new Set(),
    status: 'cold',
    error: null,
    hydratedAt: 0,
    revision: 0,
  };
  state.collections.set(scopeKey, slice);
  return slice;
}

function bumpCollectionRevision(slice: CollectionSlice): void {
  slice.revision += 1;
}

function genId(prefix: string): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

// ─── Bootstrap (cold-start) ────────────────────────────────────────────────

/**
 * Loads the persisted mutation queue and snapshots from AsyncStorage. Safe
 * to call multiple times for the same actor (idempotent via cached
 * promise). When called with a different actor we discard the previous
 * inCases requiring a fresh bootstrap pass:
  //  - actor changed (multi-account device).
  //  - first call was actor-less and now we have one (need to load that
  //    actor's library/collection snapshots).
  const needsReboot =
    bootstrapPromise !== null &&
    requested !== null &&
    bootstrappedActorId !== requested;
  if (needsReboot
 * Plan Maestro 2026 §3.5: this is the moment where local-first kicks in.
 * After this completes, library + open collections are already populated
 * from disk; subsequent hydrations only touch the network if the snapshot
 * is older than the stale threshold.
 */
export function bootstrapInventoryStore(actorId?: string | null): Promise<void> {
  const requested = actorId ? String(actorId) : null;
  // If the actor changed (login -> different user), reset and bootstrap fresh.
  if (bootstrappedActorId !== null && requested !== null && bootstrappedActorId !== requested) {
    state.library = {
      collections: [],
      status: 'cold',
      error: null,
      hydratedAt: 0,
      revision: state.library.revision + 1,
    };
    state.collections.clear();
    bootstrapPromise = null;
    bootstrappedActorId = null;
  }
  // First-time actor adoption: an earlier actor-less bootstrap (called from
  // hooks before AuthContext resolved) loaded the queue but not the library
  // snapshot. As soon as we know the real actor, run a one-time disk load
  // for its library so the next hydrateLibrary() can serve from disk and
  // skip the network entirely.
  if (bootstrappedActorId === null && requested !== null && bootstrapPromise !== null) {
    console.log('[inventory-store] adopt actor after actorless bootstrap', { actor: requested.slice(0, 8) });
    bootstrappedActorId = requested;
    bootstrapPromise = bootstrapPromise.then(async () => {
      const lib = await loadPersistedLibrary(requested);
      if (lib && Array.isArray(lib.collections)) {
        console.log('[inventory-store] disk snapshot loaded', { count: lib.collections.length, ageMs: Date.now() - lib.hydratedAt });
        state.library.collections = lib.collections as LibrarySlice['collections'];
        state.library.status = 'ready';
        state.library.hydratedAt = lib.hydratedAt;
        state.library.error = null;
        state.library.revision += 1;
        notify();
      } else {
        console.log('[inventory-store] no disk snapshot for actor');
      }
    });
    return bootstrapPromise;
  }
  if (!bootstrapPromise) {
    bootstrappedActorId = requested;
    bootstrapPromise = (async () => {
      // 1. Mutation queue — must come first so any in-flight mutations are
      //    re-applied on top of restored snapshots below.
      const persisted = await loadPersistedQueue();
      if (persisted.length > 0) {
        state.queue.push(...persisted);
      }

      if (requested) {
        // 2. Library snapshot.
        const lib = await loadPersistedLibrary(requested);
        if (lib && Array.isArray(lib.collections)) {
          console.log('[inventory-store] bootstrap disk hit', { count: lib.collections.length, ageMs: Date.now() - lib.hydratedAt });
          state.library.collections = lib.collections as LibrarySlice['collections'];
          state.library.status = 'ready';
          state.library.hydratedAt = lib.hydratedAt;
          state.library.error = null;
          state.library.revision += 1;
        } else {
          console.log('[inventory-store] bootstrap with actor: no snapshot');
        }
        // 3. Per-scope collection snapshots: we don't preload them all here
        //    (could be many); they're loaded lazily on first hydrateCollection.
      } else {
        console.log('[inventory-store] bootstrap actorless (queue only)');
      }

      notify();
      if (state.queue.length > 0) {
        scheduleSync();
      }
    })();
  }
  return bootstrapPromise;
}

// ─── Hydration ─────────────────────────────────────────────────────────────

/**
 * Local-first library hydration (Plan Maestro 2026 §3.5).
 *
 * Behavior:
 *  - If a fresh persisted snapshot exists (< STALE_THRESHOLD_MS old): no-op.
 *    The bootstrap already populated `state.library` from disk.
 *  - If `force: true` (pull-to-refresh) OR the snapshot is stale: pulls from
 *    the server and overwrites + persists.
 *  - Subsequent calls without `force` while data is fresh do nothing —
 *    re-mounting the screen does NOT cost a Render handler.
 */
export async function hydrateLibrary(
  actorId: string | null | undefined,
  options?: { force?: boolean },
): Promise<void> {
  if (!actorId) {
    state.library.status = 'error';
    state.library.error = 'No actor';
    notify();
    return;
  }
  // Ensure bootstrap has run for this actor so persisted snapshots are
  // already in-memory before we decide whether to skip the network.
  await bootstrapInventoryStore(actorId);

  if (!options?.force) {
    if (state.library.status === 'loading') return;
    if (isLibraryFresh()) {
      console.log('[inventory-store] hydrateLibrary served from disk', { ageMs: Date.now() - state.library.hydratedAt });
      return; // local-first: serve from disk, no network.
    }
  }
  // Coalesce concurrent hydrations: parallel callers (mount + focus +
  // refresh event) must share a single in-flight network request so we
  // avoid notify-storms (status=loading → ready → loading…) that produce
  // visible mount/unmount flicker in consumer screens.
  if (libraryInFlight) {
    console.log('[inventory-store] hydrateLibrary join in-flight');
    return libraryInFlight;
  }
  console.log('[inventory-store] hydrateLibrary fetching from network', { force: !!options?.force, status: state.library.status, hydratedAt: state.library.hydratedAt });
  // Stale-while-revalidate: only surface a "loading" status when we have
  // nothing to render yet. Otherwise keep `ready` so cards stay mounted.
  const hadData = state.library.collections.length > 0 && state.library.hydratedAt > 0;
  if (!hadData) {
    state.library.status = 'loading';
  }
  state.library.error = null;
  notify();

  libraryInFlight = (async () => {
    try {
      const pageSize = 120;
      const collected: any[] = [];
      for (let page = 1; page <= 10; page += 1) {
        const chunk = await withTimeout(
          inventoryApi.getMyCollections(actorId, page, pageSize),
          'getMyCollections',
        );
        if (!Array.isArray(chunk) || chunk.length === 0) break;
        collected.push(...chunk);
        if (chunk.length < pageSize) break;
      }
      state.library.collections = collected;
      state.library.status = 'ready';
      state.library.hydratedAt = Date.now();
      state.library.revision += 1;
      schedulePersistLibrary();
      notify();
    } catch (err) {
      // If we have a stale-but-usable snapshot, prefer it over surfacing the
      // error: local-first is also failure-resilient.
      if (state.library.collections.length > 0 && state.library.hydratedAt > 0) {
        state.library.status = 'ready';
        state.library.error = null;
      } else {
        state.library.status = 'error';
        state.library.error = err instanceof Error ? err.message : 'Library load failed';
      }
      notify();
    } finally {
      libraryInFlight = null;
    }
  })();
  return libraryInFlight;
}

/**
 * Local-first collection hydration (Plan Maestro 2026 §3.5).
 *
 *  - Lazily loads the persisted snapshot for this scope on first access.
 *  - If the snapshot is fresh (< stale threshold), no network call is made.
 *  - On a forced refresh or stale snapshot, fetches from server, replaces
 *    the slice, persists it, and re-applies queued mutations on top so
 *    optimistic state survives the merge.
 */
export async function hydrateCollection(
  scope: { collectionId: string; userCollectionId?: string | null },
  actorId: string | null | undefined,
  options?: { force?: boolean },
): Promise<void> {
  const collectionId = String(scope.collectionId);
  const userCollectionId = scope.userCollectionId ? String(scope.userCollectionId) : null;
  const slice = ensureCollectionSlice(collectionId, userCollectionId);

  if (!actorId) {
    slice.status = 'error';
    slice.error = 'No actor';
    bumpCollectionRevision(slice);
    notify();
    return;
  }

  // Ensure bootstrap (queue + library) has run for this actor.
  await bootstrapInventoryStore(actorId);

  // Lazy-load the persisted snapshot for this scope on first cold access.
  if (slice.status === 'cold' && slice.hydratedAt === 0) {
    const persisted = await loadPersistedCollection(actorId, slice.scopeKey);
    if (persisted && persisted.collectionId === collectionId) {
      slice.collection = persisted.collection;
      slice.userCollectionSnapshot = persisted.userCollectionSnapshot;
      slice.items = persisted.items as any[];
      slice.ownedItemIds = new Set(persisted.ownedItemIds);
      slice.wishlistItemIds = new Set(persisted.wishlistItemIds);
      slice.newItemIds = new Set(persisted.newItemIds);
      const copyMap = new Map<string, DisplayItem[]>();
      for (const [itemId, copies] of Object.entries(persisted.copiesByItem || {})) {
        copyMap.set(itemId, (copies as DisplayItem[]) || []);
      }
      slice.copiesByItemId = copyMap;
      slice.status = 'ready';
      slice.hydratedAt = persisted.hydratedAt;
      slice.error = null;
      bumpCollectionRevision(slice);
      // Re-apply pending queue on top of the restored snapshot.
      reapplyQueuedMutationsForScope(slice.scopeKey);
      notify();
    }
  }

  if (!options?.force) {
    if (slice.status === 'loading') return;
    if (isCollectionFresh(slice)) return; // local-first: serve from disk.
  }
  // Stale-while-revalidate: only flip to 'loading' when we have nothing to
  // render yet. Otherwise keep the slice 'ready' so the screen never
  // unmounts its cards (which would replay StaggeredAppear and read as a
  // visual flicker on every focus regain).
  const sliceHadData = slice.items.length > 0 && slice.hydratedAt > 0;
  if (!sliceHadData) {
    slice.status = 'loading';
  }
  slice.error = null;
  bumpCollectionRevision(slice);
  notify();

  try {
    const [catalogCollection, scopedData, userCollectionSnapshot] = await Promise.all([
      withTimeout(wikiApi.getCollection(collectionId), 'getCollection'),
      withTimeout(
        inventoryApi.getCollectionItemsWithUserData(
          actorId,
          collectionId,
          userCollectionId || undefined,
        ),
        'getCollectionItemsWithUserData',
      ),
      userCollectionId
        ? withTimeout(
            inventoryApi.getUserCollectionById(userCollectionId),
            'getUserCollectionById',
          ).catch(() => null)
        : Promise.resolve(null),
    ]);

    const ownedSet = new Set<string>();
    const wishlistSet = new Set<string>();
    const newSet = new Set<string>();
    const copyMap = new Map<string, DisplayItem[]>();
    const items: any[] = [];

    const collectionName = catalogCollection?.name;

    for (const entry of scopedData.Items as any[]) {
      const template = entry?.TemplateItem;
      const itemId = String(template?.Id || '');
      if (!itemId) continue;

      const versions = Array.isArray(template?.Versions) ? template.Versions : [];
      const latestVersion = versions[0] || null;
      const templateCollection = template?.Collection;
      const resolvedYearRaw =
        template?.Year ??
        template?.year ??
        latestVersion?.Year ??
        latestVersion?.year ??
        templateCollection?.Year ??
        templateCollection?.year;
      const resolvedYearNumeric = Number(resolvedYearRaw);
      const resolvedYear =
        Number.isFinite(resolvedYearNumeric) && resolvedYearNumeric > 0
          ? Math.trunc(resolvedYearNumeric)
          : undefined;
      const resolvedPublisherName =
        template?.PublisherName || templateCollection?.PublisherName || null;
      const resolvedTagName =
        templateCollection?.CollectionTagName || templateCollection?.TagName || null;

      const ownedCopies = Array.isArray(entry?.OwnedCopies)
        ? entry.OwnedCopies.map(mapInventoryCopy)
        : [];
      const wishlistCopies = Array.isArray(entry?.WishlistCopies)
        ? entry.WishlistCopies.map(mapInventoryCopy)
        : [];
      copyMap.set(itemId, [...ownedCopies, ...wishlistCopies]);

      if (ownedCopies.length > 0) {
        ownedSet.add(itemId);
        if (ownedCopies.some((c: { Status?: string }) => isFreshCopyStatus(c.Status))) {
          newSet.add(itemId);
        }
      } else if (wishlistCopies.length > 0) {
        wishlistSet.add(itemId);
      }

      items.push({
        ...template,
        id: itemId,
        name: template?.Name,
        number: template?.Number,
        imageUrl:
          template?.ImageUrl ||
          latestVersion?.ImageUrl ||
          templateCollection?.PrimaryImageUrl ||
          templateCollection?.ImageUrl,
        description: template?.Description,
        itemVersionId: latestVersion?.Id || template?.ItemVersionId || null,
        itemVersion: latestVersion,
        versionName: latestVersion?.VersionName,
        versionCode: latestVersion?.VersionCode,
        colorVariant: latestVersion?.ColorVariant,
        finish: latestVersion?.Finish ?? latestVersion?.finish,
        gradingService: latestVersion?.GradingService,
        gradeValue: latestVersion?.GradeValue,
        estimatedValue: latestVersion?.EstimatedValue,
        autographDetails: latestVersion?.AutographDetails,
        serialNumberRange: latestVersion?.SerialNumberRange,
        rarity: template?.Rarity || latestVersion?.Rarity,
        variantsCount: versions.length,
        tagName: resolvedTagName,
        collectionTagName: resolvedTagName,
        collectionName:
          template?.CollectionName || templateCollection?.Name || collectionName,
        publisherName: resolvedPublisherName,
        year: resolvedYear,
        collection:
          templateCollection || {
            name: collectionName,
            year: catalogCollection?.year,
            publisherName: resolvedPublisherName || catalogCollection?.publisherName,
            publisher: catalogCollection?.publisher,
          },
      });
    }

    slice.collection = catalogCollection;
    slice.userCollectionSnapshot = userCollectionSnapshot;
    slice.items = items;
    slice.copiesByItemId = copyMap;
    slice.ownedItemIds = ownedSet;
    slice.wishlistItemIds = wishlistSet;
    slice.newItemIds = newSet;
    slice.status = 'ready';
    slice.hydratedAt = Date.now();
    slice.error = null;
    bumpCollectionRevision(slice);

    // Re-apply any queued mutations that target this scope so optimistic
    // state survives the snapshot replacement.
    reapplyQueuedMutationsForScope(slice.scopeKey);
    schedulePersistCollection(slice);
    notify();
  } catch (err) {
    // If we already have a usable snapshot in memory, prefer it over an
    // error state — local-first stays online when the network blinks.
    if (slice.hydratedAt > 0 && slice.items.length > 0) {
      slice.status = 'ready';
      slice.error = null;
    } else {
      slice.status = 'error';
      slice.error = err instanceof Error ? err.message : 'Collection load failed';
    }
    bumpCollectionRevision(slice);
    notify();
  }
}

// ─── Optimistic mutations ──────────────────────────────────────────────────

interface EnqueueAddCopyInput {
  scope: { collectionId: string; userCollectionId?: string | null };
  itemId: string;
  itemVersionId?: string | null;
  status?: string;
  acquisitionType?: string;
  condition?: string;
  currency?: string;
}

export interface EnqueueAddCopyResult {
  tempCopyId: string;
}

export function enqueueAddCopy(input: EnqueueAddCopyInput): EnqueueAddCopyResult {
  const collectionId = String(input.scope.collectionId);
  const userCollectionId = input.scope.userCollectionId
    ? String(input.scope.userCollectionId)
    : null;
  const slice = ensureCollectionSlice(collectionId, userCollectionId);
  const tempCopyId = `__pending::${input.itemId}::${genId('cp')}`;

  // Optimistic apply.
  const existing = slice.copiesByItemId.get(input.itemId) || [];
  const optimisticCopy: DisplayItem = {
    Id: tempCopyId,
    Status: (input.status as DisplayItem['Status']) || 'Active',
  } as DisplayItem;
  slice.copiesByItemId.set(input.itemId, [...existing, optimisticCopy]);
  slice.ownedItemIds.add(input.itemId);
  // If it was wishlist-only, owning a copy graduates it out of the wishlist
  // ghost state (visually).
  slice.wishlistItemIds.delete(input.itemId);
  bumpCollectionRevision(slice);

  const mutation: AddCopyMutation = {
    id: genId('mut'),
    kind: 'addCopy',
    createdAt: Date.now(),
    scopeKey: slice.scopeKey,
    attempts: 0,
    itemId: input.itemId,
    tempCopyId,
    userCollectionId,
    itemVersionId: input.itemVersionId ?? null,
    status: input.status || 'Active',
    acquisitionType: input.acquisitionType,
    condition: input.condition,
    currency: input.currency,
  };
  state.queue.push(mutation);
  schedulePersist();
  scheduleSync();
  notify();

  return { tempCopyId };
}

export function enqueueActivateNewCopy(
  scope: { collectionId: string; userCollectionId?: string | null },
  itemId: string,
  copyId: string,
): void {
  const collectionIdStr = String(scope.collectionId);
  const targetUcId = scope.userCollectionId ? String(scope.userCollectionId) : null;
  const slice = ensureCollectionSlice(collectionIdStr, targetUcId);

  // 1) Local-first apply on the tapped scope: flip Status, bind UC, drop
  //    NEW marker only if no remaining copy is still New/Unclassified.
  const copies = slice.copiesByItemId.get(itemId) || [];
  const updated = copies.map((c) =>
    c.Id === copyId
      ? ({
          ...c,
          Status: 'Active',
          UserCollectionId: targetUcId ?? (c as any).UserCollectionId ?? null,
        } as DisplayItem)
      : c,
  );
  slice.copiesByItemId.set(itemId, updated);
  slice.ownedItemIds.add(itemId);
  const stillNewHere = updated.some(
    (c) => isFreshCopyStatus(c.Status),
  );
  if (!stillNewHere) slice.newItemIds.delete(itemId);
  bumpCollectionRevision(slice);

  // 2) Propagate to sibling slices of the SAME catalog collection but a
  //    DIFFERENT user_collection. NEW copies float across siblings while
  //    unbound; once bound, they must disappear from siblings instantly so
  //    the user does not see a phantom NEW badge there. We never re-fetch
  //    server state for this — purely local reconciliation.
  for (const [, sib] of state.collections) {
    if (sib === slice) continue;
    if (sib.collectionId !== collectionIdStr) continue;
    if ((sib.userCollectionId ?? null) === targetUcId) continue;
    const sibCopies = sib.copiesByItemId.get(itemId);
    if (!sibCopies || sibCopies.length === 0) continue;
    const filtered = sibCopies.filter((c) => c.Id !== copyId);
    if (filtered.length === sibCopies.length) continue;
    sib.copiesByItemId.set(itemId, filtered);
    const sibStillOwned = filtered.some((c) => c.Status !== 'InWishlist');
    const sibStillNew = filtered.some(
      (c) => isFreshCopyStatus(c.Status),
    );
    if (!sibStillOwned) sib.ownedItemIds.delete(itemId);
    if (!sibStillNew) sib.newItemIds.delete(itemId);
    bumpCollectionRevision(sib);
  }

  const mutation: ActivateNewCopyMutation = {
    id: genId('mut'),
    kind: 'activateNewCopy',
    createdAt: Date.now(),
    scopeKey: slice.scopeKey,
    attempts: 0,
    itemId,
    copyId,
    userCollectionId: targetUcId,
  };
  state.queue.push(mutation);
  schedulePersist();
  scheduleSync();
  notify();
}

export function enqueueUpdateCopy(
  scope: { collectionId: string; userCollectionId?: string | null },
  itemId: string,
  copyId: string,
  patch: Record<string, unknown>,
): void {
  const slice = ensureCollectionSlice(
    String(scope.collectionId),
    scope.userCollectionId ? String(scope.userCollectionId) : null,
  );
  const copies = slice.copiesByItemId.get(itemId) || [];
  // Patch field names are PascalCase end-to-end; apply verbatim.
  const updated = copies.map((c) =>
    c.Id === copyId ? ({ ...c, ...patch } as DisplayItem) : c,
  );
  slice.copiesByItemId.set(itemId, updated);
  bumpCollectionRevision(slice);

  const mutation: UpdateCopyMutation = {
    id: genId('mut'),
    kind: 'updateCopy',
    createdAt: Date.now(),
    scopeKey: slice.scopeKey,
    attempts: 0,
    copyId,
    patch,
  };
  state.queue.push(mutation);
  schedulePersist();
  scheduleSync();
  notify();
}

export function enqueueRemoveCopy(
  scope: { collectionId: string; userCollectionId?: string | null },
  itemId: string,
  copyId: string,
): void {
  const slice = ensureCollectionSlice(
    String(scope.collectionId),
    scope.userCollectionId ? String(scope.userCollectionId) : null,
  );
  const copies = slice.copiesByItemId.get(itemId) || [];
  const remaining = copies.filter((c) => c.Id !== copyId);
  slice.copiesByItemId.set(itemId, remaining);
  const stillOwned = remaining.some((c) => c.Status !== 'InWishlist');
  if (!stillOwned) {
    slice.ownedItemIds.delete(itemId);
    slice.newItemIds.delete(itemId);
  }
  bumpCollectionRevision(slice);

  // Don't enqueue removal of pending copies that never made it to the
  // server; cancel the queued add instead — but only if the add has not
  // already been dispatched (inFlight). Cancelling an in-flight add would
  // leak a phantom server-side copy with no matching client mutation.
  if (copyId.startsWith('__pending::')) {
    const matchingAdd = state.queue.find(
      (m): m is AddCopyMutation =>
        m.kind === 'addCopy' && m.tempCopyId === copyId,
    );
    if (matchingAdd && !matchingAdd.inFlight) {
      state.queue = state.queue.filter((m) => m.id !== matchingAdd.id);
      schedulePersist();
      notify();
      return;
    }
    // The add is already on the wire. We cannot send a removeCopy with the
    // temp id; defer the removal until reconciliation rewrites it to the
    // real id. For now, optimistic local removal stays in place — the next
    // forced hydration will reconcile authoritatively.
    notify();
    return;
  }

  const mutation: RemoveCopyMutation = {
    id: genId('mut'),
    kind: 'removeCopy',
    createdAt: Date.now(),
    scopeKey: slice.scopeKey,
    attempts: 0,
    copyId,
    itemId,
  };
  state.queue.push(mutation);
  schedulePersist();
  scheduleSync();
  notify();
}

export function enqueueUpdateUserCollection(
  scope: { collectionId: string; userCollectionId: string },
  patch: Record<string, unknown>,
): void {
  const slice = ensureCollectionSlice(
    String(scope.collectionId),
    String(scope.userCollectionId),
  );
  if (slice.userCollectionSnapshot) {
    slice.userCollectionSnapshot = { ...slice.userCollectionSnapshot, ...patch };
    bumpCollectionRevision(slice);
  }

  const mutation: UpdateUserCollectionMutation = {
    id: genId('mut'),
    kind: 'updateUserCollection',
    createdAt: Date.now(),
    scopeKey: slice.scopeKey,
    attempts: 0,
    userCollectionId: String(scope.userCollectionId),
    patch,
  };
  state.queue.push(mutation);
  schedulePersist();
  scheduleSync();
  notify();
}

/**
 * Re-applies the optimistic effect of queued mutations against a freshly
 * hydrated slice so user actions taken while loading are not visually lost.
 *
 * Skips mutations marked `inFlight`: their server response is already in
 * the snapshot we just merged, so re-adding the optimistic placeholder
 * would double-count.
 */
function reapplyQueuedMutationsForScope(scopeKey: CollectionScopeKey): void {
  const slice = state.collections.get(scopeKey);
  if (!slice) return;
  for (const mutation of state.queue) {
    if (mutation.scopeKey !== scopeKey) continue;
    if (mutation.inFlight) continue;
    if (mutation.kind === 'addCopy') {
      const existing = slice.copiesByItemId.get(mutation.itemId) || [];
      if (existing.some((c) => c.Id === mutation.tempCopyId)) continue;
      slice.copiesByItemId.set(mutation.itemId, [
        ...existing,
        { Id: mutation.tempCopyId, Status: mutation.status as DisplayItem['Status'] } as DisplayItem,
      ]);
      slice.ownedItemIds.add(mutation.itemId);
      slice.wishlistItemIds.delete(mutation.itemId);
    } else if (mutation.kind === 'activateNewCopy') {
      const copies = slice.copiesByItemId.get(mutation.itemId) || [];
      const updated = copies.map((c) =>
        c.Id === mutation.copyId
          ? ({
              ...c,
              Status: 'Active',
              UserCollectionId: mutation.userCollectionId
                ?? (c as any).UserCollectionId
                ?? null,
            } as DisplayItem)
          : c,
      );
      slice.copiesByItemId.set(mutation.itemId, updated);
      slice.ownedItemIds.add(mutation.itemId);
      slice.newItemIds.delete(mutation.itemId);
    } else if (mutation.kind === 'updateCopy') {
      // Apply the patch (translated to camelCase) over every item's copies.
      const displayPatch: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(mutation.patch)) {
        const localKey = key.charAt(0).toLowerCase() + key.slice(1);
        displayPatch[localKey] = value;
      }
      for (const [itemId, copies] of slice.copiesByItemId.entries()) {
        let touched = false;
        const updated = copies.map((c) => {
          if (c.Id !== mutation.copyId) return c;
          touched = true;
          return { ...c, ...displayPatch } as DisplayItem;
        });
        if (touched) slice.copiesByItemId.set(itemId, updated);
      }
    } else if (mutation.kind === 'removeCopy') {
      const copies = slice.copiesByItemId.get(mutation.itemId) || [];
      const filtered = copies.filter((c) => c.Id !== mutation.copyId);
      slice.copiesByItemId.set(mutation.itemId, filtered);
      const stillOwned = filtered.some((c) => c.Status !== 'InWishlist');
      const stillNew = filtered.some(
        (c) => isFreshCopyStatus(c.Status),
      );
      if (!stillOwned) slice.ownedItemIds.delete(mutation.itemId);
      if (!stillNew) slice.newItemIds.delete(mutation.itemId);
    } else if (mutation.kind === 'updateUserCollection') {
      if (slice.userCollectionSnapshot) {
        const local: Record<string, unknown> = {};
        for (const [key, value] of Object.entries(mutation.patch)) {
          const localKey = key.charAt(0).toLowerCase() + key.slice(1);
          local[localKey] = value;
        }
        slice.userCollectionSnapshot = { ...slice.userCollectionSnapshot, ...local };
      }
    }
  }
  bumpCollectionRevision(slice);
}

// ─── Sync worker ───────────────────────────────────────────────────────────

async function drainQueue(): Promise<void> {
  if (state.syncing) return;
  if (state.queue.length === 0) return;
  state.syncing = true;
  notify();

  try {
    // Snapshot of mutations to process this pass; group by kind for batching.
    const snapshot = [...state.queue];
    const addCopies = snapshot.filter((m): m is AddCopyMutation => m.kind === 'addCopy');
    const otherMutations = snapshot.filter((m) => m.kind !== 'addCopy');

    // ─── Batch addCopy ────────────────────────────────────────────────────
    if (addCopies.length > 0) {
      // Mark the batch as in-flight so any concurrent hydration / removal
      // is aware these mutations have already been dispatched.
      for (const m of addCopies) m.inFlight = true;
      try {
        const entries = addCopies.map((m) => ({
          itemId: m.itemId,
          itemVersionId: m.itemVersionId || undefined,
          userCollectionId: m.userCollectionId || undefined,
          count: 1,
          status: m.status,
          condition: m.condition,
          acquisitionType: m.acquisitionType,
          currency: m.currency,
        }));
        await inventoryApi.addItemsToInventoryBatch(entries);

        // The batch endpoint returns count metadata only, not individual ids.
        // Fetch the scope snapshots ONCE per scope to resolve the real copy
        // ids for the items we just created. This is a write-side-only refetch
        // and does NOT trigger the UI refresh listener.
        const scopesTouched = new Set(addCopies.map((m) => m.scopeKey));
        for (const scopeKey of scopesTouched) {
          await reconcileScopeAfterAdd(scopeKey, addCopies.filter((m) => m.scopeKey === scopeKey));
        }
        // Remove these mutations from the queue.
        const successfulIds = new Set(addCopies.map((m) => m.id));
        state.queue = state.queue.filter((m) => !successfulIds.has(m.id));
        // Library counters depend on inventory aggregates; mark stale so
        // the next Library focus picks up the new counts.
        state.library.hydratedAt = 0;
        // Cross-tab broadcast for other features (e.g., wishlist/trading)
        // that still rely on the legacy bus. The Library/CollectionItems
        // hooks ignore this event by construction.
        emitInventoryRefresh('items');
        emitInventoryRefresh('collections');
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        for (const m of addCopies) {
          m.inFlight = false;
          m.attempts += 1;
          m.lastError = message;
          if (m.attempts >= MAX_ATTEMPTS) {
            // Drop after too many attempts and roll back the optimistic copy.
            rollbackAddCopy(m);
            state.queue = state.queue.filter((q) => q.id !== m.id);
          }
        }
      }
    }

    // ─── Individual mutations ────────────────────────────────────────────
    for (const mutation of otherMutations) {
      mutation.inFlight = true;
      try {
        await applySingleMutation(mutation);
        state.queue = state.queue.filter((m) => m.id !== mutation.id);        // All non-add mutations affect counters or collection metadata.
        state.library.hydratedAt = 0;        emitInventoryRefresh('items');
        if (mutation.kind === 'updateUserCollection') {
          emitInventoryRefresh('collections');
        }
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        mutation.inFlight = false;
        mutation.attempts += 1;
        mutation.lastError = message;
        if (mutation.attempts >= MAX_ATTEMPTS) {
          rollbackOther(mutation);
          state.queue = state.queue.filter((q) => q.id !== mutation.id);
        }
      }
    }
  } finally {
    state.syncing = false;
    schedulePersist();
    notify();
    // If new mutations arrived while syncing, schedule another pass.
    if (state.queue.length > 0) {
      scheduleSync();
    }
  }
}

async function reconcileScopeAfterAdd(
  scopeKey: CollectionScopeKey,
  scopeMutations: AddCopyMutation[],
): Promise<void> {
  const slice = state.collections.get(scopeKey);
  if (!slice) return;
  try {
    const data = await withTimeout(
      inventoryApi.getCollectionItemsWithUserData(
        // actorId is read server-side from auth; we pass undefined as the
        // wrapper resolves it anyway.
        undefined,
        slice.collectionId,
        slice.userCollectionId || undefined,
      ),
      'reconcileScopeAfterAdd',
    );
    // For each item touched, replace the placeholder copies with the real
    // ones from the server while preserving any newer pending mutations.
    const touchedItemIds = new Set(scopeMutations.map((m) => m.itemId));
    // Truly-pending temp ids: mutations queued but NOT in this in-flight
    // batch. The in-flight ones are about to be filtered out of the queue
    // anyway; their server copies are already in the snapshot we just read.
    const inFlightBatchIds = new Set(scopeMutations.map((m) => m.id));
    const pendingTempIds = new Set(
      state.queue
        .filter(
          (m): m is AddCopyMutation =>
            m.kind === 'addCopy' &&
            m.scopeKey === scopeKey &&
            !inFlightBatchIds.has(m.id),
        )
        .map((m) => m.tempCopyId),
    );

    for (const entry of data.Items as any[]) {
      const itemId = String(entry?.TemplateItem?.Id || '');
      if (!touchedItemIds.has(itemId)) continue;
      const ownedCopies = Array.isArray(entry?.OwnedCopies)
        ? entry.OwnedCopies.map(mapInventoryCopy)
        : [];
      const wishlistCopies = Array.isArray(entry?.WishlistCopies)
        ? entry.WishlistCopies.map(mapInventoryCopy)
        : [];
      // Preserve still-pending placeholders that have not been confirmed.
      const localCopies = slice.copiesByItemId.get(itemId) || [];
      const stillPending = localCopies.filter((c) => pendingTempIds.has(String(c.Id)));
      slice.copiesByItemId.set(itemId, [...ownedCopies, ...wishlistCopies, ...stillPending]);
      if (ownedCopies.length > 0) {
        slice.ownedItemIds.add(itemId);
      }
      const hasNew = ownedCopies.some(
        (c: { Status?: string }) => isFreshCopyStatus(c.Status),
      );
      if (hasNew) slice.newItemIds.add(itemId);
    }
    bumpCollectionRevision(slice);
  } catch {
    // Reconciliation failures are non-fatal; the optimistic state stays
    // visible and the next hydration will pick up the truth.
  }
}

async function applySingleMutation(mutation: Mutation): Promise<void> {
  if (mutation.kind === 'activateNewCopy') {
    await inventoryApi.updateInventoryItem(mutation.copyId, {
      Status: 'Active',
      // When the activation happens inside a specific UserCollection, also
      // bind the copy server-side so it stops floating across siblings.
      ...(mutation.userCollectionId
        ? { UserCollectionId: mutation.userCollectionId }
        : {}),
    });
    return;
  }
  if (mutation.kind === 'updateCopy') {
    await inventoryApi.updateInventoryItem(mutation.copyId, mutation.patch as any);
    return;
  }
  if (mutation.kind === 'removeCopy') {
    await inventoryApi.removeItemFromInventory(mutation.copyId);
    return;
  }
  if (mutation.kind === 'updateUserCollection') {
    await inventoryApi.updateUserCollection(mutation.userCollectionId, mutation.patch as any);
    return;
  }
}

function rollbackAddCopy(mutation: AddCopyMutation): void {
  const slice = state.collections.get(mutation.scopeKey);
  if (!slice) return;
  const copies = slice.copiesByItemId.get(mutation.itemId) || [];
  const remaining = copies.filter((c) => c.Id !== mutation.tempCopyId);
  slice.copiesByItemId.set(mutation.itemId, remaining);
  if (!remaining.some((c) => c.Status !== 'InWishlist')) {
    slice.ownedItemIds.delete(mutation.itemId);
  }
  bumpCollectionRevision(slice);
}

function rollbackOther(mutation: Mutation): void {
  // Best-effort: trigger a fresh hydration on the affected scope so the UI
  // returns to server truth.
  const slice = state.collections.get(mutation.scopeKey);
  if (!slice) return;
  slice.status = 'cold';
  bumpCollectionRevision(slice);
}

// ─── Public API ────────────────────────────────────────────────────────────

export function subscribe(listener: () => void): () => void {
  subscribers.add(listener);
  return () => {
    subscribers.delete(listener);
  };
}

export function getState(): InternalState {
  return state;
}

export function getCollectionSlice(
  collectionId: string,
  userCollectionId?: string | null,
): CollectionSlice | undefined {
  return state.collections.get(
    makeCollectionScopeKey(String(collectionId), userCollectionId ? String(userCollectionId) : null),
  );
}

export function hasPendingMutationsForScope(scopeKey: CollectionScopeKey): boolean {
  return state.queue.some((m) => m.scopeKey === scopeKey);
}

/**
 * Applies the local effect of a copy removal that the SERVER already
 * confirmed externally (e.g., from inside the Inspector's own delete flow).
 * No mutation is enqueued because the server-side state is already correct.
 *
 * Sweeps every item in the slice so that, even if the caller didn't know
 * which item the copy belonged to, the local state stays consistent.
 */
export function applyServerConfirmedRemoval(
  scope: { collectionId: string; userCollectionId?: string | null },
  copyId: string,
): void {
  if (!copyId) return;
  const slice = ensureCollectionSlice(
    String(scope.collectionId),
    scope.userCollectionId ? String(scope.userCollectionId) : null,
  );
  let mutated = false;
  for (const [itemId, copies] of Array.from(slice.copiesByItemId.entries())) {
    const filtered = copies.filter((c) => String(c.Id) !== copyId);
    if (filtered.length === copies.length) continue;
    mutated = true;
    if (filtered.length === 0) slice.copiesByItemId.delete(itemId);
    else slice.copiesByItemId.set(itemId, filtered);
    const stillOwned = filtered.some((c) => c.Status !== 'InWishlist');
    const stillNew = filtered.some(
      (c) => isFreshCopyStatus(c.Status),
    );
    if (!stillOwned) slice.ownedItemIds.delete(itemId);
    if (!stillNew) slice.newItemIds.delete(itemId);
    break;
  }
  if (mutated) {
    bumpCollectionRevision(slice);
    // Library counts depend on owned aggregates; mark stale so the next
    // Library focus regain re-hydrates accurate numbers.
    state.library.hydratedAt = 0;
    notify();
    // Cross-tab fan-out so trading/wishlist of others can reconcile.
    emitInventoryRefresh('items');
    emitInventoryRefresh('collections');
  }
}

/**
 * Reconciles the store after a NEW-copy activation that was performed
 * OUTSIDE the queued mutation pipeline (e.g. Variants screen, which has to
 * await the PATCH response synchronously to learn the chosen ItemVersionId).
 *
 * Updates the bound scope (Status='Active', UserCollectionId) and removes
 * the copy from every sibling slice (same catalog collection, different
 * user_collection) so the floating NEW badge disappears instantly across
 * the whole app — without re-hydrating from the server.
 */
export function applyExternalActivation(
  scope: { collectionId: string; userCollectionId?: string | null },
  itemId: string,
  copyId: string,
): void {
  if (!itemId || !copyId) return;
  const collectionIdStr = String(scope.collectionId);
  const targetUcId = scope.userCollectionId ? String(scope.userCollectionId) : null;

  // Update the scope where the copy now lives (create the slice if absent;
  // the Variants screen may activate without ever opening CollectionItems).
  const target = ensureCollectionSlice(collectionIdStr, targetUcId);
  const copies = target.copiesByItemId.get(itemId) || [];
  const updated = copies.map((c) =>
    c.Id === copyId
      ? ({
          ...c,
          Status: 'Active',
          UserCollectionId: targetUcId ?? (c as any).UserCollectionId ?? null,
        } as DisplayItem)
      : c,
  );
  target.copiesByItemId.set(itemId, updated);
  target.ownedItemIds.add(itemId);
  const stillNewHere = updated.some(
    (c) => isFreshCopyStatus(c.Status),
  );
  if (!stillNewHere) target.newItemIds.delete(itemId);
  bumpCollectionRevision(target);

  // Sweep sibling slices.
  for (const [, sib] of state.collections) {
    if (sib === target) continue;
    if (sib.collectionId !== collectionIdStr) continue;
    if ((sib.userCollectionId ?? null) === targetUcId) continue;
    const sibCopies = sib.copiesByItemId.get(itemId);
    if (!sibCopies || sibCopies.length === 0) continue;
    const filtered = sibCopies.filter((c) => c.Id !== copyId);
    if (filtered.length === sibCopies.length) continue;
    sib.copiesByItemId.set(itemId, filtered);
    const sibStillOwned = filtered.some((c) => c.Status !== 'InWishlist');
    const sibStillNew = filtered.some(
      (c) => isFreshCopyStatus(c.Status),
    );
    if (!sibStillOwned) sib.ownedItemIds.delete(itemId);
    if (!sibStillNew) sib.newItemIds.delete(itemId);
    bumpCollectionRevision(sib);
  }

  notify();
}

export function forceFlush(): Promise<void> {
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  return drainQueue();
}

/**
 * Best-effort helper for tests / debugging. Not used in production paths.
 */
export function _resetForTests(): void {
  state.library = {
    collections: [],
    status: 'cold',
    error: null,
    hydratedAt: 0,
    revision: 0,
  };
  state.collections.clear();
  state.queue = [];
  state.syncing = false;
  state.revision = 0;
  subscribers.clear();
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  if (queuePersistTimer) {
    clearTimeout(queuePersistTimer);
    queuePersistTimer = null;
  }
  bootstrapPromise = null;
}

/**
 * Clears all per-actor state. Call on logout / actor switch so the next
 * user's session starts from a clean slate (no cached collections from the
 * previous identity, no queued mutations addressed to the wrong actor).
 *
 * Subscribers are NOT cleared because React components stay mounted across
 * the auth transition; they will simply observe empty state until the new
 * actor's hydration completes.
 */
export function resetInventoryStore(): void {
  state.library = {
    collections: [],
    status: 'cold',
    error: null,
    hydratedAt: 0,
    revision: 0,
  };
  state.collections.clear();
  state.queue = [];
  if (syncTimer) {
    clearTimeout(syncTimer);
    syncTimer = null;
  }
  void persistQueue([]);
  notify();
}
