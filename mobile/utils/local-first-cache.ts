/**
 * Local-first AsyncStorage cache layer (Plan Maestro 2026 §3.5).
 *
 * Pattern: stale-while-revalidate, but with the disk as the authoritative
 * source for the FIRST paint. Used for "Tier A" data the user owns
 * (profile, settings, wallet projection) where:
 *
 *   - Cold-start MUST paint instantly from disk if anything is cached.
 *   - We only hit Render if the disk snapshot is older than `staleMs`.
 *   - On a network error, the disk snapshot prevails — no error UI for
 *     data we already have offline.
 *
 * Mutations remain the responsibility of each caller (typically: write
 * local + enqueue PATCH via outbox or just call the API and overwrite the
 * local snapshot on success). This module deliberately does not expose
 * a write helper to keep the contract narrow.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

type Snapshot<T> = {
  value: T;
  hydratedAt: number;
};

export interface LocalFirstOptions<T> {
  /** Storage key. Must be unique per data type + actor. */
  key: string;
  /** Function that performs the network fetch when needed. */
  fetcher: () => Promise<T>;
  /** Snapshot considered fresh while age < staleMs. Default 24h. */
  staleMs?: number;
  /** When true, ignores the freshness window and always refetches. */
  force?: boolean;
  /**
   * Called as soon as a disk snapshot is available, before the network
   * round-trip finishes. The caller can use this to render immediately
   * while a background revalidation runs.
   */
  onLocalHit?: (value: T, hydratedAt: number) => void;
}

/**
 * Reads a snapshot from AsyncStorage. Returns null on miss or parse error.
 */
export async function loadLocalSnapshot<T>(key: string): Promise<Snapshot<T> | null> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed.hydratedAt === 'number' && parsed.hydratedAt > 0 && 'value' in parsed) {
      return parsed as Snapshot<T>;
    }
    return null;
  } catch {
    return null;
  }
}

/** Writes a snapshot to AsyncStorage. Non-throwing. */
export async function saveLocalSnapshot<T>(key: string, value: T): Promise<void> {
  try {
    const snapshot: Snapshot<T> = { value, hydratedAt: Date.now() };
    await AsyncStorage.setItem(key, JSON.stringify(snapshot));
  } catch {
    // Persistence failures are non-fatal; in-memory state continues.
  }
}

/** Removes a snapshot. Used on logout / actor switch. */
export async function clearLocalSnapshot(key: string): Promise<void> {
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // ignore
  }
}

/**
 * Stale-while-revalidate fetch:
 *
 *   1. If a fresh snapshot exists and `force` is false, returns it without
 *      hitting the network.
 *   2. Otherwise calls `onLocalHit` with the stale snapshot (if any), then
 *      runs the fetcher and persists the new value.
 *   3. On network error with a usable disk snapshot, returns the snapshot
 *      and swallows the error.
 */
export async function localFirst<T>(opts: LocalFirstOptions<T>): Promise<T> {
  const staleMs = opts.staleMs ?? 24 * 60 * 60_000;
  const cached = await loadLocalSnapshot<T>(opts.key);
  const isFresh =
    cached !== null &&
    !opts.force &&
    Date.now() - cached.hydratedAt < staleMs;

  if (isFresh) {
    return cached.value;
  }

  if (cached && opts.onLocalHit) {
    try {
      opts.onLocalHit(cached.value, cached.hydratedAt);
    } catch {
      // ignore
    }
  }

  try {
    const fresh = await opts.fetcher();
    await saveLocalSnapshot(opts.key, fresh);
    return fresh;
  } catch (err) {
    if (cached) return cached.value;
    throw err;
  }
}
