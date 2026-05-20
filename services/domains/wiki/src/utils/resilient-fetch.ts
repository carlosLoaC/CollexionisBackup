import { withColdStartRetry } from '@collexionis/lib/utils';
import type { Logger } from '@nestjs/common';

/**
 * Inter-service POST that tolerates Render cold-start sleep.
 *
 * Strategy (no-anti-sleep policy, 2026-05-19):
 *  - Per-attempt 60s timeout (enough for typical cold wake ~30-60s).
 *  - 3 attempts with exponential backoff (2s -> 4s -> 8s + jitter).
 *  - Total worst case ~3 min, well under any user-facing timeout.
 *  - Throws on persistent failure so callers can record the failure and
 *    decide whether to surface the error or queue for retry.
 *
 * Caller is responsible for ensuring the downstream endpoint is idempotent
 * (governance/suggestions and inventory/mark-reclassification both are).
 */
export async function resilientPost(
  url: string,
  body: unknown,
  options: {
    headers?: Record<string, string>;
    label: string;
    logger?: Logger;
  },
): Promise<Response> {
  return withColdStartRetry(
    async () => {
      const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(options.headers ?? {}) },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(60_000),
      });
      // Treat 5xx + 408/425/429 as retryable cold-start signals.
      if (
        response.status >= 500 ||
        response.status === 408 ||
        response.status === 425 ||
        response.status === 429
      ) {
        const text = await response.text().catch(() => '');
        throw new Error(`HTTP ${response.status}${text ? ` ${text}` : ''}`);
      }
      return response;
    },
    {
      attempts: 3,
      baseDelayMs: 2_000,
      maxDelayMs: 8_000,
      logger: options.logger,
      label: options.label,
    },
  );
}
