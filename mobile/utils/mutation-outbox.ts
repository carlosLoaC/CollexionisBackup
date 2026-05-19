/**
 * Mutation Outbox — durable, idempotent, retryable write queue.
 *
 * Why this exists
 * ───────────────
 * Mobile networks are flaky. We want every user edit to feel instant (handled
 * via {@link ../utils/entity-overlay.ts}) AND to eventually reach the server
 * exactly once, even if the user closes the app or loses signal mid-flush.
 *
 * Design
 * ──────
 * • Each mutation is identified by a stable `clientId` (UUIDv4 generated when
 *   enqueued). Handlers may use it as an Idempotency-Key against backends
 *   that support it. Without backend support we still avoid double-enqueueing
 *   the same operation by coalescing patches on identical (kind, targetId).
 *
 * • Mutations are persisted to AsyncStorage so they survive process kills.
 *
 * • Handlers are registered per `kind` and receive the resolved payload.
 *   Handler success → entry removed.
 *   Handler failure → entry retained, attempts++, backoff scheduled.
 *
 * • Backoff: exponential with jitter — 2s, 4s, 8s, 16s, 32s, 60s (cap).
 *
 * • Drain triggers:
 *     1. Immediately after enqueue (best path)
 *     2. NetInfo connectivity transitions to "connected"
 *     3. App foreground transition
 *     4. Periodic timer (every 30s) while there are pending entries
 *
 * • Coalescing: when enqueueing a mutation for the same (kind, targetId) as a
 *   pending entry, payloads are merged (later wins per field). This keeps the
 *   queue bounded for chatty UIs (every keystroke does not produce a new row).
 *
 * • Cross-tenant safety: handlers are responsible for resolving the correct
 *   actor for a mutation. The outbox is a generic transport.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import NetInfo from '@react-native-community/netinfo';
import { AppState, type AppStateStatus } from 'react-native';

export type MutationKind = 'user_item.update' | 'user_collection.update';

export type MutationEntry = {
  clientId: string;
  kind: MutationKind;
  targetId: string;
  payload: Record<string, unknown>;
  attempts: number;
  nextAttemptAt: number;
  createdAt: number;
  lastError?: string;
};

type MutationHandler = (entry: MutationEntry) => Promise<void>;

const STORAGE_KEY = '@collexionis_mutation_outbox_v1';
const BACKOFF_STEPS_MS = [2_000, 4_000, 8_000, 16_000, 32_000, 60_000];
const DRAIN_INTERVAL_MS = 30_000;

const handlers = new Map<MutationKind, MutationHandler>();
const listeners = new Set<() => void>();

let memoryQueue: MutationEntry[] = [];
let initialized = false;
let initPromise: Promise<void> | null = null;
let draining = false;
let drainScheduledAt = 0;
let drainTimer: ReturnType<typeof setTimeout> | null = null;
let periodicTimer: ReturnType<typeof setInterval> | null = null;

function uuid(): string {
  // RFC4122 v4 (string-only, no native deps). Adequate as idempotency key.
  const hex = (n: number) => n.toString(16);
  const rand = () => Math.floor(Math.random() * 0x10000);
  const part = (count: number) => Array.from({ length: count }, rand).map((n) => hex(0x10000 | n).slice(1)).join('');
  return `${part(2)}-${part(1)}-4${part(1).slice(1)}-${(8 + Math.floor(Math.random() * 4)).toString(16)}${part(1).slice(1)}-${part(3)}`;
}

function notify(): void {
  listeners.forEach((fn) => { try { fn(); } catch { /* swallow */ } });
}

async function persist(): Promise<void> {
  try {
    if (memoryQueue.length === 0) {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } else {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(memoryQueue));
    }
  } catch {
    // AsyncStorage failure cannot break user flow; queue remains in memory.
  }
}

/**
 * Real persisted entity ids (UUIDv4) always satisfy this.
 * Optimistic client-side ids start with `__pending::` and MUST NOT be
 * sent to the server (would 404 forever).
 */
function isPersistableTargetId(id: unknown): boolean {
  if (typeof id !== 'string' || !id) return false;
  if (id.startsWith('__pending::')) return false;
  if (id.startsWith('__local::')) return false;
  return true;
}

async function load(): Promise<void> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as MutationEntry[]) : [];
    // Sanitize on boot: drop any entry persisted by an older build that has
    // an optimistic/empty id. These can never succeed and only consume bandwidth
    // + battery ("consumo hormiga").
    memoryQueue = parsed.filter((e) => isPersistableTargetId(e?.targetId));
    if (memoryQueue.length !== parsed.length) {
      await persist();
    }
  } catch {
    memoryQueue = [];
  }
}

/**
 * HTTP status codes that indicate the request will never succeed by
 * retrying (auth/permission/not-found/validation). Dropping these prevents
 * an infinite retry storm against the API.
 */
const PERMANENT_FAILURE_STATUS = new Set<number>([400, 401, 403, 404, 405, 409, 410, 422]);

function extractStatusCode(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const anyErr = err as { statusCode?: unknown; status?: unknown };
  const sc = anyErr.statusCode ?? anyErr.status;
  return typeof sc === 'number' ? sc : null;
}

function backoffFor(attempts: number): number {
  const idx = Math.min(attempts, BACKOFF_STEPS_MS.length - 1);
  const base = BACKOFF_STEPS_MS[idx];
  const jitter = Math.floor(Math.random() * Math.min(1_000, base * 0.25));
  return base + jitter;
}

function scheduleDrain(delayMs: number): void {
  const fireAt = Date.now() + delayMs;
  if (drainTimer && drainScheduledAt <= fireAt) return;
  if (drainTimer) clearTimeout(drainTimer);
  drainScheduledAt = fireAt;
  drainTimer = setTimeout(() => {
    drainTimer = null;
    drainScheduledAt = 0;
    void drain();
  }, Math.max(0, delayMs));
}

async function drain(): Promise<void> {
  if (draining) return;
  await ensureInitialized();
  if (memoryQueue.length === 0) return;
  draining = true;
  try {
    const now = Date.now();
    const ready = memoryQueue.filter((e) => e.nextAttemptAt <= now);
    for (const entry of ready) {
      const handler = handlers.get(entry.kind);
      if (!handler) {
        // No handler — keep entry and try again on next drain (handler may register later).
        entry.nextAttemptAt = Date.now() + backoffFor(entry.attempts);
        continue;
      }
      try {
        await handler(entry);
        memoryQueue = memoryQueue.filter((e) => e.clientId !== entry.clientId);
        notify();
      } catch (err) {
        const status = extractStatusCode(err);
        // Permanent client errors (404/403/400/etc.) will NEVER succeed.
        // Drop the entry to avoid retry storms — they would only burn battery
        // and bandwidth on the device and pollute server logs.
        if (status != null && PERMANENT_FAILURE_STATUS.has(status)) {
          if (__DEV__) {
            console.warn(
              `[mutation-outbox] dropping ${entry.kind} ${entry.targetId} after permanent ${status}: ${err instanceof Error ? err.message : String(err)}`,
            );
          }
          memoryQueue = memoryQueue.filter((e) => e.clientId !== entry.clientId);
          notify();
          continue;
        }
        entry.attempts += 1;
        entry.lastError = err instanceof Error ? err.message : String(err);
        entry.nextAttemptAt = Date.now() + backoffFor(entry.attempts);
      }
    }
    await persist();

    // If anything still pending, schedule the next attempt for the soonest one.
    if (memoryQueue.length > 0) {
      const soonest = memoryQueue.reduce((min, e) => Math.min(min, e.nextAttemptAt), Number.POSITIVE_INFINITY);
      const delay = Math.max(0, soonest - Date.now());
      scheduleDrain(delay);
    }
  } finally {
    draining = false;
  }
}

async function ensureInitialized(): Promise<void> {
  if (initialized) return;
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await load();
    initialized = true;
    // React to connectivity restoration.
    try {
      NetInfo.addEventListener((state) => {
        if (state.isConnected && memoryQueue.length > 0) {
          scheduleDrain(0);
        }
      });
    } catch { /* NetInfo unavailable — periodic drain still works */ }
    // React to foreground.
    try {
      AppState.addEventListener('change', (next: AppStateStatus) => {
        if (next === 'active' && memoryQueue.length > 0) scheduleDrain(0);
      });
    } catch { /* noop */ }
    // Periodic safety net.
    if (!periodicTimer) {
      periodicTimer = setInterval(() => {
        if (memoryQueue.length > 0) scheduleDrain(0);
      }, DRAIN_INTERVAL_MS);
    }
    // If we resumed with pending entries, kick a drain.
    if (memoryQueue.length > 0) scheduleDrain(0);
  })();
  return initPromise;
}

export function registerMutationHandler(kind: MutationKind, handler: MutationHandler): void {
  handlers.set(kind, handler);
  // New handler may unblock pending entries.
  if (initialized && memoryQueue.length > 0) scheduleDrain(0);
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

export function pendingCount(): number {
  return memoryQueue.length;
}

export function getPendingForTarget(kind: MutationKind, targetId: string): Record<string, unknown> | null {
  const entry = memoryQueue.find((e) => e.kind === kind && e.targetId === targetId);
  return entry ? entry.payload : null;
}

/**
 * Enqueue a mutation. If a pending entry already exists for the same
 * (kind, targetId), its payload is merged (later wins per field) — this is the
 * coalescing behavior that keeps the queue bounded for chatty editors.
 */
export async function enqueueMutation(kind: MutationKind, targetId: string, payload: Record<string, unknown>): Promise<void> {
  if (!isPersistableTargetId(targetId)) {
    // Optimistic/local ids never reach the server. Caller MUST wait until the
    // entity is persisted (real id) before enqueueing patches against it.
    if (__DEV__) {
      console.warn(`[mutation-outbox] rejected enqueue for non-persistable id: ${kind} ${String(targetId)}`);
    }
    return;
  }
  await ensureInitialized();
  const existing = memoryQueue.find((e) => e.kind === kind && e.targetId === targetId);
  if (existing) {
    existing.payload = { ...existing.payload, ...payload };
    existing.nextAttemptAt = Date.now();
  } else {
    memoryQueue.push({
      clientId: uuid(),
      kind,
      targetId,
      payload: { ...payload },
      attempts: 0,
      nextAttemptAt: Date.now(),
      createdAt: Date.now(),
    });
  }
  await persist();
  notify();
  scheduleDrain(0);
}

/**
 * Force a drain attempt now (e.g. when the inspector closes and we want to
 * flush the user's edits before they navigate away).
 */
export async function flushOutboxNow(): Promise<void> {
  await ensureInitialized();
  await drain();
}

export function startMutationOutbox(): void {
  void ensureInitialized();
}

/**
 * Wipe the outbox completely. Call on logout / account switch so a previous
 * actor's pending writes can never be replayed under a new session (which
 * would 403 forever and waste battery).
 */
export async function purgeOutbox(): Promise<void> {
  memoryQueue = [];
  if (drainTimer) { clearTimeout(drainTimer); drainTimer = null; drainScheduledAt = 0; }
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch { /* noop */ }
  notify();
}
