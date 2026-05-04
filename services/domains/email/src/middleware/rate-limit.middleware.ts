import { Injectable, NestMiddleware, OnModuleDestroy } from '@nestjs/common';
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
  private readonly maxInMemoryEntries = 10_000;
  private readonly cleanupIntervalMs = 30_000;
  private cleanupTimerId: ReturnType<typeof setInterval> | null = null;

  private readonly defaultPolicy: RateLimitPolicy = {
    key: 'default',
    maxRequests: 180,
    windowMs: 15 * 60 * 1000,
  };

  private readonly sensitivePolicies: { matcher: RegExp; policy: RateLimitPolicy }[] = [
    {
      matcher: /\/api\/email\/(send-verification-code|verification|password-reset)$/i,
      policy: { key: 'email-auth-flow', maxRequests: 30, windowMs: 15 * 60 * 1000 },
    },
    {
      matcher: /\/api\/email\/(welcome|welcome-pioneer|invitation|transaction-completed)$/i,
      policy: { key: 'email-core-send', maxRequests: 60, windowMs: 15 * 60 * 1000 },
    },
  ];

  constructor() {
    this.cleanupTimerId = setInterval(() => this.cleanupExpiredEntries(), this.cleanupIntervalMs);
    this.cleanupTimerId.unref();
  }

  onModuleDestroy() {
    if (this.cleanupTimerId) {
      clearInterval(this.cleanupTimerId);
      this.cleanupTimerId = null;
    }
  }

  use(req: Request, res: Response, next: NextFunction) {
    const path = req.originalUrl || req.path || '';
    if (
      path === '/' ||
      path === '/health' ||
      path === '/metrics' ||
      path.startsWith('/docs')
    ) {
      return next();
    }

    // Server-to-server calls authenticate via x-system-api-key / x-service-token /
    // x-system-key (validated by EmailInternalAuthGuard). These share a single
    // proxy egress IP across all internal services, so applying a per-IP rate
    // limit would saturate the bucket and block legitimate inter-service traffic
    // (signup -> email, password-reset -> email, etc.). The internal token IS
    // the authorization signal; bypass rate limiting when it's present and let
    // the guard reject it if invalid.
    const hasInternalToken =
      Boolean(req.headers['x-system-api-key']) ||
      Boolean(req.headers['x-service-token']) ||
      Boolean(req.headers['x-system-key']);
    if (hasInternalToken) {
      return next();
    }

    const policy = this.resolvePolicy(path);
    const identifier = this.getIdentifier(req);
    const key = `${policy.key}:${identifier}`;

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

    res.setHeader('X-RateLimit-Mode', 'local');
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
    const actorIdHeader = req.headers['x-actor-id'];
    const actorId = Array.isArray(actorIdHeader) ? actorIdHeader[0] : actorIdHeader;

    // SECURITY: Do NOT use x-forwarded-for — leftmost entry is user-controlled,
    // trivially spoofed to bypass per-IP rate limits.
    // Express sets req.ip correctly when trust proxy is configured at infra level.
    return actorId || req.ip || req.socket?.remoteAddress || 'unknown';
  }

  private cleanupExpiredEntries() {
    const now = Date.now();

    for (const [key, value] of this.store.entries()) {
      if (value.resetTime < now) {
        this.store.delete(key);
      }
    }

    if (this.store.size <= this.maxInMemoryEntries) {
      return;
    }

    const itemsToTrim = Math.ceil(this.store.size * 0.1);
    const sortedByReset = Array.from(this.store.entries()).sort((a, b) => a[1].resetTime - b[1].resetTime);
    for (let i = 0; i < itemsToTrim; i++) {
      this.store.delete(sortedByReset[i][0]);
    }
  }
}
