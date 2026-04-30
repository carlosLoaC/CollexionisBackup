/**
 * Configuration options for ResilientHttpModule.
 *
 * Defaults are tuned for Render free-tier cold-start: per-attempt timeout
 * generous enough to ride a wake-up, total retries enough to absorb a
 * 60–90s wake window with exponential backoff.
 */
export interface ResilientHttpOptions {
  /**
   * Per-attempt timeout (ms). Each retry gets a fresh window.
   * Default: 30_000 (30s).
   */
  perAttemptTimeoutMs?: number;

  /**
   * Maximum total attempts (including the first one).
   * Default: 4. Combined with backoff (3s → 6s → 12s) this absorbs
   * a 60–90s Render cold-start without surfacing failures.
   */
  maxAttempts?: number;

  /**
   * Base delay between attempts (ms). Doubled per attempt up to maxDelayMs.
   * Default: 3_000.
   */
  baseDelayMs?: number;

  /**
   * Cap on delay between attempts (ms).
   * Default: 12_000.
   */
  maxDelayMs?: number;

  /**
   * If set, only retry when the request URL hostname matches one of these
   * patterns. Useful to limit retries to internal services and skip 3rd
   * party APIs (Supabase, Resend, Stripe) that have their own SLOs and
   * idempotency semantics.
   *
   * Patterns support exact hostname or substring match.
   * Default: undefined → retry every host.
   *
   * Example: ['onrender.com', 'collexionis-'] retries only Render services.
   */
  allowedHostPatterns?: string[];

  /**
   * If true, retry POST/PATCH on 5xx responses (in addition to network
   * errors). Default: false — POST/PATCH are non-idempotent so we only
   * retry them on connection errors (server never received the request).
   *
   * Set true ONLY if your POST endpoints are idempotent (e.g. you use
   * Idempotency-Key headers throughout).
   */
  retryNonIdempotentOn5xx?: boolean;

  /**
   * Optional logger. If omitted, falls back to NestJS default Logger.
   */
  loggerContext?: string;
}

export const RESILIENT_HTTP_OPTIONS = Symbol('RESILIENT_HTTP_OPTIONS');

export const DEFAULT_RESILIENT_HTTP_OPTIONS: Required<
  Omit<ResilientHttpOptions, 'allowedHostPatterns' | 'loggerContext'>
> & {
  allowedHostPatterns?: string[];
  loggerContext: string;
} = {
  perAttemptTimeoutMs: 30_000,
  maxAttempts: 4,
  baseDelayMs: 3_000,
  maxDelayMs: 12_000,
  retryNonIdempotentOn5xx: false,
  loggerContext: 'ResilientHttp',
};
