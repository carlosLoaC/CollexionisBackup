/**
 * AsyncStorage persistence layer for the inventory store.
 *
 * Plan Maestro 2026 §3.5 (local-first):
 *
 * Persists:
 *  - The mutation queue (so user taps are never lost even if the network is
 *    down at the moment of the action).
 *  - Library snapshot (list of user collections) per actor, with timestamp.
 *  - Per-scope collection snapshots (catalog + items + user-collection
 *    metadata + derived id sets), with timestamp.
 *
 * Why we now persist snapshots (we did not before): re-fetching from Render
 * on every cold-start was costing us free-tier hours unnecessarily. The
 * snapshot is rebuilt by the server only when the local copy exceeds the
 * stale threshold (defaults in store.ts). User mutations always go through
 * the outbox and update the local snapshot optimistically, so the persisted
 * data stays coherent with what the user just did.
 *
 * Schema versioning: each storage key carries a `/vN` suffix. Bump on
 * incompatible shape changes; older data is silently dropped (the next
 * sync rebuilds it).
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Mutation } from './types';

const QUEUE_KEY = '@collexionis/inventory/queue/v1';
const LIBRARY_KEY_PREFIX = '@collexionis/inventory/library/v1:';
const COLLECTION_KEY_PREFIX = '@collexionis/inventory/collection/v1:';

export async function loadPersistedQueue(): Promise<Mutation[]> {
  try {
    const raw = await AsyncStorage.getItem(QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    // Defensive: drop entries missing required base fields.
    return parsed.filter(
      (m: any) =>
        m &&
        typeof m.id === 'string' &&
        typeof m.kind === 'string' &&
        typeof m.scopeKey === 'string',
    ) as Mutation[];
  } catch {
    return [];
  }
}

export async function persistQueue(queue: Mutation[]): Promise<void> {
  try {
    if (queue.length === 0) {
      await AsyncStorage.removeItem(QUEUE_KEY);
      return;
    }
    await AsyncStorage.setItem(QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // Persistence failures are non-fatal; in-memory queue keeps running.
  }
}

// ─── Library snapshot ──────────────────────────────────────────────────────

export type PersistedLibrarySnapshot = {
  collections: unknown[];
  hydratedAt: number;
};

function libraryKey(actorId: string): string {
  return `${LIBRARY_KEY_PREFIX}${actorId}`;
}

export async function loadPersistedLibrary(actorId: string): Promise<PersistedLibrarySnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(libraryKey(actorId));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      Array.isArray(parsed.collections) &&
      typeof parsed.hydratedAt === 'number' &&
      parsed.hydratedAt > 0
    ) {
      return parsed as PersistedLibrarySnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export async function persistLibrary(
  actorId: string,
  snapshot: PersistedLibrarySnapshot,
): Promise<void> {
  try {
    await AsyncStorage.setItem(libraryKey(actorId), JSON.stringify(snapshot));
  } catch {
    // non-fatal
  }
}

// ─── Collection snapshot ───────────────────────────────────────────────────

export type PersistedCollectionSnapshot = {
  collectionId: string;
  userCollectionId: string | null;
  collection: unknown;
  userCollectionSnapshot: unknown;
  items: unknown[];
  /**
   * Copies indexed by itemId, stored as a plain record (Map is not JSON-
   * serializable). Rebuilt to a Map at hydration time. Persisted because
   * the user expects "X NEW, Y ACTIVE" indicators to appear instantly on
   * cold-start without a network round-trip.
   */
  copiesByItem: Record<string, unknown[]>;
  ownedItemIds: string[];
  wishlistItemIds: string[];
  newItemIds: string[];
  hydratedAt: number;
};

function collectionKey(actorId: string, scopeKey: string): string {
  return `${COLLECTION_KEY_PREFIX}${actorId}:${scopeKey}`;
}

export async function loadPersistedCollection(
  actorId: string,
  scopeKey: string,
): Promise<PersistedCollectionSnapshot | null> {
  try {
    const raw = await AsyncStorage.getItem(collectionKey(actorId, scopeKey));
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      typeof parsed.collectionId === 'string' &&
      Array.isArray(parsed.items) &&
      typeof parsed.hydratedAt === 'number' &&
      parsed.hydratedAt > 0
    ) {
      return parsed as PersistedCollectionSnapshot;
    }
    return null;
  } catch {
    return null;
  }
}

export async function persistCollection(
  actorId: string,
  scopeKey: string,
  snapshot: PersistedCollectionSnapshot,
): Promise<void> {
  try {
    await AsyncStorage.setItem(collectionKey(actorId, scopeKey), JSON.stringify(snapshot));
  } catch {
    // non-fatal
  }
}
