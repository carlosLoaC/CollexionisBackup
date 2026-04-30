/**
 * Cold-start resilience helpers (Render free tier).
 *
 * Render free-tier services hibernate after ~15 min idle and take ~30-90s
 * to wake up. The user-facing request must NEVER wait synchronously for
 * a non-critical side effect (email, CRM, analytics) that may itself be
 * waking up a different service — that's how we end up with HTTP timeouts
 * on the client even though the primary write succeeded.
 *
 * Three primitives, applied uniformly across all services:
 *
 * 1. `fireAndForget(fn, logger, label)` — for non-critical side effects.
 *    The promise is started but NOT awaited; the caller returns immediately.
 *    Errors are logged with the provided label, never thrown.
 *
 * 2. `withColdStartRetry(fn, opts)` — for critical inter-service chains.
 *    Retries the call with exponential backoff to absorb the wake-up
 *    window. Useful when the response depends on the downstream call.
 *
 * 3. `isAlreadyExistsError(err)` — for idempotent clients to detect when
 *    a retried request hit an "already created" case (which means the
 *    *first* attempt succeeded server-side, just the response was lost).
 *
 * Usage on the backend (NestJS service):
 *   import { fireAndForget } from '@collexionis/lib/utils';
 *   fireAndForget(
 *     () => this.httpService.post(emailUrl, body, { timeout: 90_000 }).toPromise(),
 *     this.logger,
 *     'sendWelcomeEmail',
 *   );
 *
 * Usage on the client (web/mobile form):
 *   try {
 *     await authApi.register(payload);
 *     setSuccess(true);
 *   } catch (err) {
 *     if (isAlreadyExistsError(err)) {
 *       setSuccess(true); // First attempt actually succeeded.
 *     } else {
 *       setError(...);
 *     }
 *   }
 */

interface MinimalLogger {
  error(message: string, ...rest: unknown[]): void;
  warn?(message: string, ...rest: unknown[]): void;
}

/**
 * Run a non-critical side effect without blocking the caller.
 * Errors are swallowed and logged; the response path is never delayed.
 */
export function fireAndForget<T>(
  fn: () => Promise<T>,
  logger: MinimalLogger,
  label: string,
): void {
  // We intentionally do not return the promise. Callers must NOT await this.
  Promise.resolve()
    .then(fn)
    .catch((err) => {
      const message = err instanceof Error ? err.message : String(err);
      logger.error(`[fire-and-forget:${label}] ${message}`);
    });
}

export interface ColdStartRetryOptions {
  /** Total attempts including the first one. Default: 3. */
  attempts?: number;
  /** Base delay between attempts in ms. Default: 1500. */
  baseDelayMs?: number;
  /** Cap on delay between attempts in ms. Default: 8000. */
  maxDelayMs?: number;
  /** Optional callback to decide whether an error is retryable. */
  isRetryable?: (err: unknown) => boolean;
  /** Optional logger for retry traces. */
  logger?: MinimalLogger;
  /** Label to include in retry logs. */
  label?: string;
}

const DEFAULT_RETRYABLE_PATTERNS = [
  /ECONNRESET/i,
  /ECONNREFUSED/i,
  /ETIMEDOUT/i,
  /ENETUNREACH/i,
  /socket hang up/i,
  /timeout/i,
  /503/,
  /502/,
  /504/,
];

function defaultIsRetryable(err: unknown): boolean {
  const message = err instanceof Error ? err.message : String(err ?? '');
  return DEFAULT_RETRYABLE_PATTERNS.some((re) => re.test(message));
}

/**
 * Retries a critical inter-service call to absorb cold-start latency.
 * Use ONLY when the caller cannot proceed without the downstream result.
 * For non-critical side effects, prefer `fireAndForget`.
 */
export async function withColdStartRetry<T>(
  fn: () => Promise<T>,
  opts: ColdStartRetryOptions = {},
): Promise<T> {
  const attempts = Math.max(1, opts.attempts ?? 3);
  const baseDelayMs = Math.max(0, opts.baseDelayMs ?? 1500);
  const maxDelayMs = Math.max(baseDelayMs, opts.maxDelayMs ?? 8000);
  const isRetryable = opts.isRetryable ?? defaultIsRetryable;

  let lastErr: unknown;
  for (let attempt = 1; attempt <= attempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (attempt === attempts || !isRetryable(err)) {
        throw err;
      }
      const delay = Math.min(maxDelayMs, baseDelayMs * Math.pow(2, attempt - 1));
      const jitter = Math.floor(Math.random() * 250);
      if (opts.logger) {
        const message = err instanceof Error ? err.message : String(err);
        opts.logger.warn?.(
          `[cold-start-retry:${opts.label ?? 'call'}] attempt ${attempt}/${attempts} failed: ${message} — retrying in ${delay + jitter}ms`,
        );
      }
      await new Promise((r) => setTimeout(r, delay + jitter));
    }
  }
  throw lastErr;
}

/**
 * Detect "user already exists" / "already registered" responses so that
 * idempotent retry clients can treat them as success. This handles the
 * common case where the FIRST signup request actually succeeded server
 * side, but the response was lost (BFF timeout, network hiccup, etc.)
 * and the user retried.
 */
export function isAlreadyExistsError(err: unknown): boolean {
  const candidates: string[] = [];
  if (err && typeof err === 'object') {
    const data = (err as { data?: unknown }).data;
    if (data && typeof data === 'object') {
      const msg = (data as { message?: unknown }).message;
      if (typeof msg === 'string') candidates.push(msg);
      if (Array.isArray(msg)) {
        for (const m of msg) if (typeof m === 'string') candidates.push(m);
      }
    }
    const message = (err as { message?: unknown }).message;
    if (typeof message === 'string') candidates.push(message);
  } else if (typeof err === 'string') {
    candidates.push(err);
  }

  const haystack = candidates.join(' | ').toLowerCase();
  if (!haystack) return false;
  return (
    haystack.includes('already been registered') ||
    haystack.includes('already registered') ||
    haystack.includes('email address has already') ||
    haystack.includes('user already exists') ||
    haystack.includes('duplicate key') ||
    haystack.includes('already exists')
  );
}
