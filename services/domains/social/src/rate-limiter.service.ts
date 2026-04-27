import { HttpException, HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Ratelimit } from '@upstash/ratelimit';
import { Redis } from '@upstash/redis';

@Injectable()
export class RateLimiterService {
  private readonly logger = new Logger(RateLimiterService.name);
  private readonly redis: Redis | null;
  private readonly limiters: Map<string, Ratelimit> = new Map();

  constructor() {
    const upstashUrl = process.env.UPSTASH_REDIS_REST_URL;
    const upstashToken = process.env.UPSTASH_REDIS_REST_TOKEN;

    if (!upstashUrl || !upstashToken) {
      this.logger.warn('Upstash Redis not configured; rate limiting disabled');
      this.redis = null;
      return;
    }

    this.redis = new Redis({
      url: upstashUrl,
      token: upstashToken,
    });
  }

  private getLimiter(name: string, config: { points: number; windowMs: number }): Ratelimit | null {
    if (!this.redis) return null;

    if (!this.limiters.has(name)) {
      this.limiters.set(
        name,
        new Ratelimit({
          redis: this.redis,
          limiter: Ratelimit.slidingWindow(config.points, `${config.windowMs}ms`),
          analytics: false,
        }),
      );
    }

    return this.limiters.get(name)!;
  }

  /**
   * Check if action is allowed for the given actor.
   * Throws TooManyRequestsException if limit exceeded.
   * Silent pass-through if Redis unavailable.
   */
  async checkLimit(
    actorId: string,
    action: string,
    config: { points: number; windowMs: number },
  ): Promise<void> {
    const limiter = this.getLimiter(`social:${action}`, config);
    if (!limiter) {
      this.logger.debug(`Rate limiter not available for action: ${action}`);
      return;
    }

    const key = `${action}:${actorId}`;
    try {
      const result = await limiter.limit(key);
      if (!result.success) {
        const resetTime = result.reset ? Math.ceil((result.reset - Date.now()) / 1000) : 60;
        throw new HttpException(`Too many ${action} requests. Retry in ${resetTime}s`, HttpStatus.TOO_MANY_REQUESTS);
      }
    } catch (error) {
      if (error instanceof HttpException) throw error;
      this.logger.error(`Rate limit check failed for ${action}:${actorId}`, error);
      // Fail open: don't block if Redis is down
    }
  }

  async checkFriendRequest(actorId: string): Promise<void> {
    await this.checkLimit(actorId, 'friend_request', {
      points: 5,
      windowMs: 60 * 1000,
    });
  }

  async checkFollow(actorId: string): Promise<void> {
    await this.checkLimit(actorId, 'follow', {
      points: 10,
      windowMs: 60 * 1000,
    });
  }

  async checkLike(actorId: string): Promise<void> {
    await this.checkLimit(actorId, 'like', {
      points: 20,
      windowMs: 60 * 1000,
    });
  }

  async checkComment(actorId: string): Promise<void> {
    await this.checkLimit(actorId, 'comment', {
      points: 10,
      windowMs: 60 * 1000,
    });
  }

  async checkClanJoin(actorId: string): Promise<void> {
    await this.checkLimit(actorId, 'clan_join', {
      points: 3,
      windowMs: 60 * 1000,
    });
  }

  async checkBlock(actorId: string): Promise<void> {
    await this.checkLimit(actorId, 'block', {
      points: 5,
      windowMs: 60 * 1000,
    });
  }
}
