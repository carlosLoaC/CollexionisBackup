import { Injectable, NestMiddleware, OnModuleDestroy } from '@nestjs/common';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextFunction, Request, Response } from 'express';

type RateLimitPolicy = {
  key: string;
  maxRequests: number;
  windowMs: number;
};

type InMemoryEntry = {
  count: number;
  resetTime: number;
};

type RequestWithUser = Request & {
  user?: { sub?: string; authUserId?: string };
};

function readActorHeader(req: Request): string | null {
  const value = req.headers['x-actor-id'];
  if (typeof value === 'string' && value.trim()) return value.trim();
  if (Array.isArray(value)) {
    const first = value.find((entry) => typeof entry === 'string' && entry.trim().length > 0);
    return first ? first.trim() : null;
  }
  return null;
}

@Injectable()
export class RateLimitMiddleware implements NestMiddleware, OnModuleDestroy {
  private readonly store = new Map<string, InMemoryEntry>();
  private readonly limiter?: Ratelimit;
  private readonly isTest = typeof process.env.JEST_WORKER_ID !== 'undefined';
  private readonly isProduction = process.env.NODE_ENV === 'production' && !this.isTest;
  private readonly limiterTimeoutMs = Number(process.env.UPSTASH_RATELIMIT_TIMEOUT_MS || 250);
  private readonly failOpen = String(process.env.UPSTASH_RATELIMIT_FAIL_OPEN || 'true').trim().toLowerCase() !== 'false';
  private readonly maxInMemoryEntries = 10_000; // DoS protection: was 50K
  private readonly cleanupIntervalMs = 30_000; // Background cleanup every 30s
  private cleanupTimerId: ReturnType<typeof setInterval> | null = null;
  private readonly defaultPolicy: RateLimitPolicy = {
    key: 'default',
    maxRequests: 300,
    windowMs: 15 * 60 * 1000,
  };
  private lastLimiterErrorAt = 0;
  private distributedDisabledUntil = 0;

  constructor() {
    const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
    const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

    if (!redisUrl || !redisToken) {
      if (this.isProduction) {
        throw new Error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production');
      }
      return;
    }

    try {
      const redis = new Redis({ url: redisUrl, token: redisToken });
      this.limiter = new Ratelimit({
        redis,
        limiter: Ratelimit.slidingWindow(this.defaultPolicy.maxRequests, `${this.defaultPolicy.windowMs} ms`),
        analytics: false,
        prefix: `notifications:ratelimit:${this.defaultPolicy.key}`,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      if (this.isProduction) {
        throw new Error(`Failed to initialize Upstash rate limiting: ${message}`);
      }
    }

    // CRITICAL: Start background cleanup timer
    if (!this.isTest) {
      this.cleanupTimerId = setInterval(() => {
        this.cleanupExpiredEntries();
      }, this.cleanupIntervalMs);
    }
  }

  onModuleDestroy() {
    if (this.cleanupTimerId) {
      clearInterval(this.cleanupTimerId);
      this.cleanupTimerId = null;
    }
  }

  async use(req: Request, res: Response, next: NextFunction) {
    const path = req.originalUrl || req.path || '';
    if (path === '/health' || path === '/metrics' || path.startsWith('/docs')) {
      return next();
    }

    const policy = this.defaultPolicy;
    const identifier = this.getIdentifier(req as RequestWithUser);
    const key = `${policy.key}:${identifier}`;

    if (this.limiter && Date.now() >= this.distributedDisabledUntil) {
      try {
        const result = await this.limitWithTimeout(this.limiter, key);
        res.setHeader('X-RateLimit-Mode', 'distributed');
        res.setHeader('X-RateLimit-Limit', String(result.limit));
        res.setHeader('X-RateLimit-Remaining', String(Math.max(0, result.remaining)));
        res.setHeader('X-RateLimit-Reset', String(result.reset));

        if (!result.success) {
          const retryAfter = Math.max(0, Math.ceil((result.reset - Date.now()) / 1000));
          res.setHeader('Retry-After', String(retryAfter));
          res.status(429).json({
            statusCode: 429,
            message: `Too many requests. Please try again after ${retryAfter} seconds.`,
          });
          return;
        }

        return next();
      } catch (err) {
        this.distributedDisabledUntil = Date.now() + 60000;
        this.logLimiterError(err);
        if (this.isProduction && !this.failOpen) {
          res.status(503).json({
            statusCode: 503,
            message: 'Rate limiting backend unavailable',
          });
          return;
        }
      }
    }

    return this.useInMemory(policy, key, res, next);
  }

  private async limitWithTimeout(limiter: Ratelimit, key: string) {
    const timeoutMs = Number.isFinite(this.limiterTimeoutMs) && this.limiterTimeoutMs > 0 ? this.limiterTimeoutMs : 250;

    return Promise.race([
      limiter.limit(key),
      new Promise<never>((_, reject) => {
        setTimeout(() => reject(new Error(`Upstash ratelimit timed out after ${timeoutMs}ms`)), timeoutMs);
      }),
    ]);
  }

  private logLimiterError(err: unknown) {
    const now = Date.now();
    if (now - this.lastLimiterErrorAt < 30000) return;
    this.lastLimiterErrorAt = now;
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[notifications][RateLimit] Distributed limiter failed (${message}). Falling back to in-memory.`);
  }

  private useInMemory(policy: RateLimitPolicy, key: string, res: Response, next: NextFunction) {
    res.setHeader('X-RateLimit-Mode', 'local');
    this.cleanupExpiredEntries();

    const now = Date.now();
    const current = this.store.get(key);
    if (!current || current.resetTime < now) {
      this.store.set(key, { count: 0, resetTime: now + policy.windowMs });
    }

    const entry = this.store.get(key)!;
    entry.count += 1;
    this.store.set(key, entry);

    if (entry.count > policy.maxRequests) {
      const retryAfter = Math.ceil((entry.resetTime - now) / 1000);
      res.setHeader('Retry-After', String(retryAfter));
      res.status(429).json({
        statusCode: 429,
        message: `Too many requests. Please try again after ${retryAfter} seconds.`,
      });
      return;
    }

    res.setHeader('X-RateLimit-Limit', String(policy.maxRequests));
    res.setHeader('X-RateLimit-Remaining', String(Math.max(0, policy.maxRequests - entry.count)));
    res.setHeader('X-RateLimit-Reset', String(entry.resetTime));
    next();
  }

  private getIdentifier(req: RequestWithUser) {
    // SECURITY: Do NOT use x-forwarded-for — leftmost entry is user-controlled,
    // trivially spoofed to bypass per-IP rate limits.
    // Express sets req.ip correctly when trust proxy is configured at infra level.
    return readActorHeader(req) || req.ip || req.socket?.remoteAddress || 'unknown';
  }

  private cleanupExpiredEntries() {
    const before = this.store.size;
    const now = Date.now();

    // Remove expired entries
    for (const [key, value] of this.store.entries()) {
      if (value.resetTime < now) {
        this.store.delete(key);
      }
    }

    const removed = before - this.store.size;
    const remaining = this.store.size;

    // CRITICAL: Use lower threshold to prevent DoS
    if (remaining > this.maxInMemoryEntries) {
      const itemsToTouch = Math.ceil(remaining * 0.1);
      const sortedByTime = Array.from(this.store.entries()).sort((a, b) => a[1].resetTime - b[1].resetTime);
      for (let i = 0; i < itemsToTouch; i++) {
        this.store.delete(sortedByTime[i][0]);
      }
      const finalSize = this.store.size;
      console.warn(
        `[notifications][RateLimit] Store size exceeded ${this.maxInMemoryEntries}. ` +
        `Trimmed ${remaining - finalSize} oldest entries. Store: ${finalSize}/${this.maxInMemoryEntries}.`
      );
    }

    if (removed > 100) {
      console.debug(`[notifications][RateLimit] Cleanup: removed ${removed} expired entries, ${remaining} remain`);
    }
  }
}
