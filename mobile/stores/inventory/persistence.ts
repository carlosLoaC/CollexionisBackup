/**
 * AsyncStorage persistence layer for the inventory store.
 *
 * Persists ONLY what is critical to survive app restarts:
 *  - The mutation queue (so user taps are never lost even if the network is
 *    down at the moment of the action).
 *
 * Snapshots of collection/library data are NOT persisted; the next hydration
 * call rebuilds them from the server. Persisting snapshots was considered and
 * rejected because (a) Prisma JSON shapes evolve and (b) the cost of a fresh
 * fetch on cold-start is negligible versus the bug surface of stale caches.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import type { Mutation } from './types';

const STORAGE_KEY = '@collexionis/inventory/queue/v1';

export async function loadPersistedQueue(): Promise<Mutation[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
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
      await AsyncStorage.removeItem(STORAGE_KEY);
      return;
    }
    await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(queue));
  } catch {
    // Persistence failures are non-fatal; in-memory queue keeps running.
  }
}
