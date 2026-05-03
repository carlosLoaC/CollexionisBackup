import { Injectable, NestMiddleware, OnModuleDestroy } from '@nestjs/common';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';
import { NextFunction, Request, Response } from 'express';

type RateLimitEntry = {
  count: number;
  resetTime: number;
};

type RateLimitPolicy = {
  key: string;
  maxRequests: number;
  windowMs: number;
};

@Injectable()
export class RateLimitMiddleware implements NestMiddleware, OnModuleDestroy {
  private readonly store = new Map<string, RateLimitEntry>();
  private readonly isTest = typeof process.env.JEST_WORKER_ID !== 'undefined';
  private readonly isProduction = process.env.NODE_ENV === 'production' && !this.isTest;
  private readonly distributedLimiters = new Map<string, Ratelimit>();
  private readonly limiterTimeoutMs = Number(process.env.UPSTASH_RATELIMIT_TIMEOUT_MS || 1500);
  private readonly failOpen = String(process.env.UPSTASH_RATELIMIT_FAIL_OPEN || 'true').trim().toLowerCase() !== 'false';
  private lastLimiterErrorAt = 0;
  private distributedDisabledUntil = 0;

  // DoS Protection: memory limits and cleanup
  private readonly maxInMemoryEntries = 10_000; // Lower threshold: was 50K = DoS vector
  private readonly cleanupIntervalMs = 30_000; // Background cleanup every 30s
  private cleanupTimerId: ReturnType<typeof setInterval> | null = null;

  private readonly defaultPolicy: RateLimitPolicy = {
    key: 'default',
    maxRequests: 120,
    windowMs: 15 * 60 * 1000,
  };

  private readonly sensitivePolicies: { matcher: RegExp; policy: RateLimitPolicy }[] = [
    {
      matcher: /\/api\/individual\/auth\/(signin|signup)$/i,
      policy: { key: 'auth-login', maxRequests: 12, windowMs: 15 * 60 * 1000 },
    },
    {
      matcher: /\/api\/individual\/auth\/email\/(verify|resend)$/i,
      policy: { key: 'auth-email-verify', maxRequests: 10, windowMs: 15 * 60 * 1000 },
    },
    {
      matcher: /\/api\/individual\/auth\/password\/reset/i,
      policy: { key: 'auth-password-reset', maxRequests: 8, windowMs: 15 * 60 * 1000 },
    },
  ];

  constructor() {
    const redisUrl = (process.env.UPSTASH_REDIS_REST_URL || '').trim();
    const redisToken = (process.env.UPSTASH_REDIS_REST_TOKEN || '').trim();

    // Keep tests deterministic and avoid network resources that can leave open handles.
    if (this.isTest) {
      return;
    }

    if (!redisUrl || !redisToken) {
      if (this.isProduction) {
        throw new Error('UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production');
      }
      return;
    }

    try {
      const redis = new Redis({ url: redisUrl, token: redisToken });
      const policies = [this.defaultPolicy, ...this.sensitivePolicies.map((p) => p.policy)];
      for (const policy of policies) {
        if (this.distributedLimiters.has(policy.key)) continue;
        this.distributedLimiters.set(
          policy.key,
          new Ratelimit({
            redis,
            limiter: Ratelimit.slidingWindow(policy.maxRequests, `${policy.windowMs} ms`),
            analytics: false,
            prefix: `auth:ratelimit:${policy.key}`,
          }),
        );
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (this.isProduction) {
        throw new Error(`Failed to initialize Upstash rate limiting: ${message}`);
      }
    }

    // CRITICAL: Start background cleanup timer to prevent DoS memory exhaustion
    if (!this.isTest) {
      this.cleanupTimerId = setInterval(() => {
        this.cleanupExpiredEntries();
      }, this.cleanupIntervalMs);
    }
  }

  onModuleDestroy() {
    // Clean up the background cleanup timer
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

    const policy = this.resolvePolicy(path);
    const identifier = this.getIdentifier(req);
    const key = `${policy.key}:${identifier}`;

    const limiter = this.distributedLimiters.get(policy.key);
    if (limiter && Date.now() >= this.distributedDisabledUntil) {
      try {
        const result = await this.limitWithTimeout(limiter, key);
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
      } catch (err: unknown) {
        this.distributedDisabledUntil = Date.now() + 60_000;
        this.logLimiterError(err);
        if (this.isProduction && !this.failOpen) {
          res.status(503).json({
            statusCode: 503,
            message: 'Rate limiting backend unavailable',
          });
          return;
        }
        // Fall through to in-memory limiter.
      }
    }

    return this.useInMemory(policy, key, res, next);
  }

  private async limitWithTimeout(
    limiter: Ratelimit,
    key: string,
  ): Promise<Awaited<ReturnType<Ratelimit['limit']>>> {
    const timeoutMs = Number.isFinite(this.limiterTimeoutMs) && this.limiterTimeoutMs > 0 ? this.limiterTimeoutMs : 1500;
    return await new Promise<Awaited<ReturnType<Ratelimit['limit']>>>((resolve, reject) => {
      const timeoutId = setTimeout(() => reject(new Error(`Upstash ratelimit timed out after ${timeoutMs}ms`)), timeoutMs);
      limiter
        .limit(key)
        .then((result) => {
          clearTimeout(timeoutId);
          resolve(result);
        })
        .catch((err) => {
          clearTimeout(timeoutId);
          reject(err);
        });
    });
  }

  private logLimiterError(err: unknown) {
    const now = Date.now();
    if (now - this.lastLimiterErrorAt < 30_000) return;
    this.lastLimiterErrorAt = now;
    const message = err instanceof Error ? err.message : String(err);
    console.warn(`[auth][RateLimit] Distributed limiter failed (${message}). Falling back to in-memory.`);
  }

  private useInMemory(policy: RateLimitPolicy, key: string, res: Response, next: NextFunction) {
    res.setHeader('X-RateLimit-Mode', 'local');

    this.cleanupExpiredEntries();
    const now = Date.now();
    const current = this.store.get(key);

    if (!current || current.resetTime < now) {
      this.store.set(key, {
        count: 0,
        resetTime: now + policy.windowMs,
      });
    }

    const entry = this.store.get(key)!;
    entry.count++;
    this.store.set(key, entry);

    if (entry.count > policy.maxRequests) {
      const retryAfter = Math.ceil((entry.resetTime - now) / 1000);
      res.setHeader('Retry-After', retryAfter.toString());
      res.status(429).json({
        statusCode: 429,
        message: `Too many requests. Please try again after ${retryAfter} seconds.`,
      });
      return;
    }

    res.setHeader('X-RateLimit-Limit', policy.maxRequests.toString());
    res.setHeader('X-RateLimit-Remaining', Math.max(0, policy.maxRequests - entry.count).toString());
    res.setHeader('X-RateLimit-Reset', entry.resetTime.toString());
    return next();
  }

  private resolvePolicy(path: string): RateLimitPolicy {
    for (const item of this.sensitivePolicies) {
      if (item.matcher.test(path)) {
        return item.policy;
      }
    }
    return this.defaultPolicy;
  }

  private getIdentifier(req: Request): string {
    // SECURITY: Do NOT use x-forwarded-for — leftmost entry is user-controlled,
    // trivially spoofed to bypass per-IP rate limits.
    // Express sets req.ip correctly when trust proxy is configured at infra level.
    const user = (req as unknown as { user?: { sub?: string; authUserId?: string } }).user;
    return user?.sub || user?.authUserId || req.ip || req.socket?.remoteAddress || 'unknown';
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

    // CRITICAL: Use lower threshold (10K instead of 50K) to prevent DoS memory exhaustion
    if (remaining > this.maxInMemoryEntries) {
      const itemsToTouch = Math.ceil(remaining * 0.1); // Remove oldest 10%
      const sortedByTime = Array.from(this.store.entries()).sort((a, b) => a[1].resetTime - b[1].resetTime);
      for (let i = 0; i < itemsToTouch; i++) {
        this.store.delete(sortedByTime[i][0]);
      }
      const finalSize = this.store.size;
      console.warn(
        `[auth][RateLimit] Store size exceeded ${this.maxInMemoryEntries}. ` +
        `Trimmed ${remaining - finalSize} oldest entries. Store: ${finalSize}/${this.maxInMemoryEntries}.`
      );
    }

    if (removed > 100) {
      console.debug(`[auth][RateLimit] Cleanup: removed ${removed} expired entries, ${remaining} remain`);
    }
  }
}
