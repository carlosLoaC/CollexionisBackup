import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { Redis } from '@upstash/redis';
import type { NextFunction, Request, Response } from 'express';

/**
 * Server-side idempotency dedup for POST/PUT/PATCH/DELETE.
 *
 * Contract:
 * - Client sends `Idempotency-Key: <uuid>` (the mobile `CollexionisRequestInit`
 *   already generates and attaches this when `retryOnFailure: true`).
 * - On first request we forward to the handler, capture the final response
 *   status + body, and cache under the key for TTL (default 10 minutes).
 * - On any subsequent request with the same key we replay the cached
 *   response WITHOUT invoking the handler. This makes POST retries safe
 *   even when the original first request succeeded but the client lost the
 *   response (Render cold-start 502s, flaky network).
 *
 * Storage: Upstash Redis (already present for rate limiting). Fails open:
 * if Redis is unavailable we let the request through so we never block the
 * funnel on observability infra.
 *
 * Scope: only applies to non-idempotent verbs (POST/PUT/PATCH/DELETE) with
 * a well-formed UUID key. GET/HEAD/OPTIONS bypass the middleware entirely.
 */

const NON_IDEMPOTENT_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
// Also accept the mobile client's fallback format `idem-<base36>-<base36>`
// when crypto.randomUUID is not available on older hermes builds.
const FALLBACK_KEY_REGEX = /^idem-[a-z0-9]{4,}-[a-z0-9]{4,}$/i;

type CachedResponse = {
  status: number;
  body: unknown;
  contentType?: string;
};

@Injectable()
export class IdempotencyMiddleware implements NestMiddleware {
  private readonly logger = new Logger('IdempotencyMiddleware');
  private readonly redis: Redis | null;
  private readonly ttlSeconds = 60 * 10; // 10 minutes
  private readonly prefix: string;

  constructor() {
    // RENDER_SERVICE_NAME is injected automatically by Render runtime.
    // SERVICE_NAME can be set explicitly in any environment.
    const serviceName = (
      process.env.RENDER_SERVICE_NAME ||
      process.env.SERVICE_NAME ||
      'svc'
    )
      .trim()
      .toLowerCase();
    this.prefix = `idem:${serviceName}`;
    const url = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
    const token = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();
    if (url && token) {
      try {
        this.redis = new Redis({ url, token });
      } catch (err) {
        this.logger.warn(
          `Idempotency disabled — failed to init Upstash: ${
            err instanceof Error ? err.message : String(err)
          }`,
        );
        this.redis = null;
      }
    } else {
      this.redis = null;
    }
  }

  async use(req: Request, res: Response, next: NextFunction): Promise<void> {
    if (!this.redis) return next();
    if (!NON_IDEMPOTENT_METHODS.has(req.method.toUpperCase())) return next();

    const rawKey = req.headers['idempotency-key'];
    const key = Array.isArray(rawKey) ? rawKey[0] : rawKey;
    if (!key || typeof key !== 'string') return next();
    if (!UUID_REGEX.test(key) && !FALLBACK_KEY_REGEX.test(key)) return next();

    const cacheKey = `${this.prefix}:${key}`;

    // Fast path: replay cached response
    try {
      const cached = (await this.redis.get(cacheKey)) as CachedResponse | null;
      if (cached && typeof cached.status === 'number') {
        res.setHeader('X-Idempotent-Replay', '1');
        if (cached.contentType) res.setHeader('content-type', cached.contentType);
        res.status(cached.status);
        if (cached.body === undefined || cached.body === null) {
          res.end();
          return;
        }
        if (typeof cached.body === 'string') {
          res.send(cached.body);
        } else {
          res.json(cached.body);
        }
        return;
      }
    } catch (err) {
      this.logger.warn(
        `Idempotency lookup failed (fail-open): ${
          err instanceof Error ? err.message : String(err)
        }`,
      );
      return next();
    }

    // Slow path: intercept response to capture + store
    const originalJson = res.json.bind(res);
    const originalSend = res.send.bind(res);
    const store = async (body: unknown): Promise<void> => {
      // Only cache successful responses. 4xx/5xx must be replay-able only
      // when the server explicitly opts in; caching errors would freeze
      // transient failures (429/503) for 10 minutes — bad UX.
      const status = res.statusCode;
      if (status < 200 || status >= 300) return;
      try {
        const payload: CachedResponse = {
          status,
          body,
          contentType: (res.getHeader('content-type') as string | undefined) || undefined,
        };
        await this.redis!.set(cacheKey, payload, { ex: this.ttlSeconds });
      } catch (err) {
        // Non-fatal: user already got the response.
        this.logger.warn(
          `Idempotency store failed: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
    };

    res.json = ((body: unknown) => {
      void store(body);
      return originalJson(body);
    }) as typeof res.json;

    res.send = ((body: unknown) => {
      void store(body);
      return originalSend(body as any);
    }) as typeof res.send;

    next();
  }
}
