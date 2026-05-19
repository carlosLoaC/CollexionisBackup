/**
 * Entity overlay store.
 *
 * In-memory map of partial patches per (kind, id) that the UI merges on top of
 * server data so user edits appear instantly, before remote confirmation.
 *
 * The overlay is the local source of truth for an entity's edited fields until
 * the outbox confirms the remote mutation succeeded, at which point the
 * overlay can be cleared (the server will hydrate the same values on next read).
 *
 * Keys are namespaced: `user_item`, `user_collection`, `user_item_image`, ...
 *
 * The store is intentionally global (singleton) because it must outlive any
 * single screen and survive navigation between tabs while the outbox drains.
 */

import { useEffect, useState } from 'react';

export type OverlayKind = 'user_item' | 'user_collection';

type Patch = Record<string, unknown>;

const overlays = new Map<string, Patch>();
const listeners = new Set<(key: string) => void>();

function makeKey(kind: OverlayKind, id: string): string {
  return `${kind}:${id}`;
}

function notify(key: string): void {
  listeners.forEach((fn) => {
    try { fn(key); } catch { /* listener errors must not break siblings */ }
  });
}

export function applyOverlay(kind: OverlayKind, id: string, patch: Patch): void {
  if (!id) return;
  const key = makeKey(kind, id);
  const current = overlays.get(key) || {};
  const merged: Patch = { ...current };
  for (const [k, v] of Object.entries(patch)) {
    if (v === undefined) {
      delete merged[k];
    } else {
      merged[k] = v;
    }
  }
  if (Object.keys(merged).length === 0) {
    overlays.delete(key);
  } else {
    overlays.set(key, merged);
  }
  notify(key);
}

export function clearOverlay(kind: OverlayKind, id: string, fields?: string[]): void {
  if (!id) return;
  const key = makeKey(kind, id);
  if (!fields || fields.length === 0) {
    if (overlays.delete(key)) notify(key);
    return;
  }
  const current = overlays.get(key);
  if (!current) return;
  const next: Patch = { ...current };
  for (const f of fields) delete next[f];
  if (Object.keys(next).length === 0) overlays.delete(key);
  else overlays.set(key, next);
  notify(key);
}

export function getOverlay(kind: OverlayKind, id: string): Patch | null {
  if (!id) return null;
  return overlays.get(makeKey(kind, id)) || null;
}

export function subscribeOverlay(listener: (key: string) => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/**
 * React hook returning the current overlay for the given entity.
 * Re-renders only when that entity's overlay changes.
 */
export function useEntityOverlay(kind: OverlayKind, id: string | null | undefined): Patch | null {
  const key = id ? makeKey(kind, String(id)) : '';
  const [snapshot, setSnapshot] = useState<Patch | null>(() => (key ? overlays.get(key) || null : null));
  useEffect(() => {
    if (!key) {
      setSnapshot(null);
      return undefined;
    }
    setSnapshot(overlays.get(key) || null);
    return subscribeOverlay((changedKey) => {
      if (changedKey === key) setSnapshot(overlays.get(key) || null);
    });
  }, [key]);
  return snapshot;
}

/**
 * Merge an entity object with its overlay (overlay wins). Pure helper; does
 * not subscribe — use {@link useEntityOverlay} in render paths that must
 * react to updates.
 */
export function mergeWithOverlay<T extends object>(kind: OverlayKind, id: string | null | undefined, base: T): T {
  if (!id) return base;
  const patch = overlays.get(makeKey(kind, String(id)));
  if (!patch) return base;
  return { ...base, ...patch } as T;
}
