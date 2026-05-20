/**
 * Inventory store — local-first source of truth for the user's library.
 *
 * Scope: ONLY the screens where the authenticated user is the sole writer of
 * their own inventory (Library + CollectionItems). Other tabs (Trading,
 * Wishlist of others, Social, Feed, Wiki) keep the legacy bidirectional flow
 * because external actors can change that state.
 *
 * Design principles:
 *  1. Single-shot hydration per scope (library / per collection). After
 *     hydration the UI reads exclusively from the local store; the network
 *     becomes a one-way mutation sink.
 *  2. Mutations apply optimistically in-memory FIRST. A persistent queue is
 *     drained by a single debounced sync worker. The server returns IDs for
 *     newly created entities, which are swapped in-place over the temporary
 *     placeholders without triggering refetches.
 *  3. The store NEVER re-fetches in reaction to its own mutations. Refresh is
 *     either user-initiated (pull-to-refresh, focus-after-stale-window) or
 *     externally triggered (deep-link with `forceRefresh: true`).
 *  4. Cross-tab fan-out: after a successful server confirm the store can
 *     optionally emit the legacy `inventory-refresh` event so OTHER tabs
 *     reconcile. The store ignores that event for the scopes it owns.
 */

import type { DisplayCollection, DisplayItem } from '@collexionis/lib/models';

// ─── Scope keys ────────────────────────────────────────────────────────────

/** Unique key for an open collection-scope view (template + optional user copy). */
export type CollectionScopeKey = string; // `${collectionId}::${userCollectionId || ''}`

export function makeCollectionScopeKey(
  collectionId: string,
  userCollectionId?: string | null,
): CollectionScopeKey {
  return `${String(collectionId)}::${String(userCollectionId || '')}`;
}

// ─── State shape ───────────────────────────────────────────────────────────

export type HydrationStatus = 'cold' | 'loading' | 'ready' | 'error';

export interface CollectionSlice {
  scopeKey: CollectionScopeKey;
  collectionId: string;
  userCollectionId: string | null;
  /** Catalog metadata (from wiki.getCollection). */
  collection: any | null;
  /** Snapshot of the user_collection record (album/binder). */
  userCollectionSnapshot: any | null;
  /** Display-ready template items (sorted by caller, store keeps insertion order). */
  items: any[];
  /** itemId → copies (mix of OWNED + WISHLIST). */
  copiesByItemId: Map<string, DisplayItem[]>;
  /** itemIds where the user has ≥1 OWNED active copy. */
  ownedItemIds: Set<string>;
  /** itemIds where the user has ≥1 WISHLIST copy and 0 owned. */
  wishlistItemIds: Set<string>;
  /** itemIds with a "New" or "Unclassified" copy (needs user action). */
  newItemIds: Set<string>;
  status: HydrationStatus;
  error: string | null;
  /** Server-reported timestamp for the most recent successful hydration. */
  hydratedAt: number;
  /** Monotonic counter bumped on each store mutation to drive renders. */
  revision: number;
}

export interface LibrarySlice {
  /** UserCollection rows owned by the actor. */
  collections: DisplayCollection[];
  status: HydrationStatus;
  error: string | null;
  hydratedAt: number;
  revision: number;
}

// ─── Mutation queue ────────────────────────────────────────────────────────

export type MutationKind =
  | 'addCopy'
  | 'activateNewCopy'
  | 'updateCopy'
  | 'removeCopy'
  | 'updateUserCollection';

export interface BaseMutation {
  id: string;
  kind: MutationKind;
  createdAt: number;
  /** Scope this mutation belongs to (for re-application on cold-start). */
  scopeKey: CollectionScopeKey;
  /** Number of failed sync attempts. */
  attempts: number;
  /** Last error message (for surfacing in UI). */
  lastError?: string;
  /**
   * True while the sync worker has already dispatched the request to the
   * server and is awaiting confirmation. Hydration re-apply skips these so
   * the response (which already lands as a real copy in the snapshot) is
   * not duplicated by an optimistic placeholder.
   */
  inFlight?: boolean;
}

export interface AddCopyMutation extends BaseMutation {
  kind: 'addCopy';
  itemId: string;
  /** Temporary client-generated id used to identify the optimistic copy. */
  tempCopyId: string;
  userCollectionId: string | null;
  itemVersionId?: string | null;
  status: string;
  acquisitionType?: string;
  condition?: string;
  currency?: string;
}

export interface ActivateNewCopyMutation extends BaseMutation {
  kind: 'activateNewCopy';
  itemId: string;
  copyId: string;
  /**
   * Target UserCollection to bind the activated copy to. When the NEW copy was
   * floating across the user's UserCollections of the same template, activation
   * commits it to this specific UserCollection. May be null when activating in
   * an unscoped (no UserCollection) context.
   */
  userCollectionId: string | null;
}

export interface UpdateCopyMutation extends BaseMutation {
  kind: 'updateCopy';
  copyId: string;
  patch: Record<string, unknown>;
}

export interface RemoveCopyMutation extends BaseMutation {
  kind: 'removeCopy';
  copyId: string;
  itemId: string;
}

export interface UpdateUserCollectionMutation extends BaseMutation {
  kind: 'updateUserCollection';
  userCollectionId: string;
  patch: Record<string, unknown>;
}

export type Mutation =
  | AddCopyMutation
  | ActivateNewCopyMutation
  | UpdateCopyMutation
  | RemoveCopyMutation
  | UpdateUserCollectionMutation;

// ─── Selector return shapes ───────────────────────────────────────────────

export interface CollectionView {
  status: HydrationStatus;
  error: string | null;
  hydrationKey: string;
  collection: any | null;
  userCollectionSnapshot: any | null;
  items: any[];
  copiesByItemId: Map<string, DisplayItem[]>;
  ownedItemIds: Set<string>;
  wishlistItemIds: Set<string>;
  newItemIds: Set<string>;
  /** True when at least one mutation is queued for this scope. */
  hasPendingMutations: boolean;
  revision: number;
}

export interface LibraryView {
  status: HydrationStatus;
  error: string | null;
  collections: DisplayCollection[];
  hydratedAt: number;
  revision: number;
}
