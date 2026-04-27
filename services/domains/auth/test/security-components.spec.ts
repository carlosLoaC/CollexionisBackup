import { ExecutionContext } from '@nestjs/common';
import { validate } from 'class-validator';
import { IndividualSignUpDto } from '@collexionis/lib/dtos';
import { CorrelationIdMiddleware } from '../src/correlation-id.middleware';
import { JwtAuthGuard } from '../src/guards/jwt-auth.guard';
import { RateLimitMiddleware } from '../src/middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from '../src/middleware/security-headers.middleware';
import { JwtStrategy } from '../src/strategies/jwt.strategy';

describe('Security Components', () => {
  describe('JwtStrategy', () => {
    it('throws when SUPABASE_JWT_SECRET is missing', () => {
      const config = { get: jest.fn().mockReturnValue(undefined) } as any;
        expect(() => new JwtStrategy(config)).toThrow('SUPABASE_JWT_SECRET is required');
    });

    it('maps payload claims in validate', async () => {
      const config = { get: jest.fn().mockReturnValue('secret') } as any;
      const strategy = new JwtStrategy(config);
      const result = await strategy.validate({ sub: 's1', authUserId: 'a1', activeActorId: 'ac1', actorType: 'INDIVIDUAL' });
      expect(result).toEqual({ sub: 's1', authUserId: 'a1', activeActorId: 'ac1', actorType: 'INDIVIDUAL' });
    });
  });

  describe('RateLimitMiddleware', () => {
    it('sets rate-limit headers and allows first request', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/individual/auth/signin', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '12');
    });

    it('blocks requests over sensitive policy threshold', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/individual/auth/signin', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      for (let i = 0; i < 13; i++) {
        await middleware.use(req, res, next);
      }

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
    });

    it('bypasses limiter for health and docs routes', async () => {
      const middleware = new RateLimitMiddleware();
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use({ originalUrl: '/health', path: '/health', headers: {}, socket: {} } as any, res, next);
      await middleware.use({ originalUrl: '/metrics', path: '/metrics', headers: {}, socket: {} } as any, res, next);
      await middleware.use({ originalUrl: '/docs', path: '/docs', headers: {}, socket: {} } as any, res, next);

      expect(next).toHaveBeenCalledTimes(3);
      expect(res.setHeader).not.toHaveBeenCalledWith('X-RateLimit-Mode', expect.any(String));
    });

    it('uses distributed limiter when available', async () => {
      const middleware = new RateLimitMiddleware() as any;
      const distributedLimiter = {
        limit: jest.fn().mockResolvedValue({ success: true, limit: 120, remaining: 119, reset: Date.now() + 60_000 }),
      };
      middleware.distributedLimiters.set('default', distributedLimiter);

      const req: any = { originalUrl: '/api/anything', headers: {}, ip: '10.0.0.1', socket: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);

      expect(distributedLimiter.limit).toHaveBeenCalled();
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'distributed');
      expect(next).toHaveBeenCalled();
    });

    it('returns 429 when distributed limiter denies request', async () => {
      const middleware = new RateLimitMiddleware() as any;
      middleware.distributedLimiters.set('default', {
        limit: jest.fn().mockResolvedValue({ success: false, limit: 120, remaining: 0, reset: Date.now() + 2000 }),
      });

      const req: any = { originalUrl: '/api/anything', headers: {}, ip: '10.0.0.8', socket: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
      expect(next).not.toHaveBeenCalled();
    });

    it('uses local limiter when distributed path is temporarily disabled', async () => {
      const middleware = new RateLimitMiddleware() as any;
      middleware.distributedDisabledUntil = Date.now() + 60_000;
      middleware.distributedLimiters.set('default', {
        limit: jest.fn().mockResolvedValue({ success: true, limit: 120, remaining: 119, reset: Date.now() + 60_000 }),
      });

      const req: any = { originalUrl: '/api/anything', headers: {}, ip: '10.0.0.9', socket: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
      expect(next).toHaveBeenCalled();
    });

    it('falls back to local limiter when distributed backend fails', async () => {
      const middleware = new RateLimitMiddleware() as any;
      const distributedLimiter = {
        limit: jest.fn().mockRejectedValue(new Error('upstash down')),
      };
      middleware.distributedLimiters.set('default', distributedLimiter);

      const req: any = {
        originalUrl: '/api/anything',
        headers: { 'x-forwarded-for': '8.8.8.8, 1.1.1.1' },
        user: { sub: 'sub-1' },
        ip: '10.0.0.2',
        socket: {},
      };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
      expect(next).toHaveBeenCalled();
      expect(middleware.distributedDisabledUntil).toBeGreaterThan(Date.now());
    });

    it('returns 503 when distributed limiter fails and fail-open is disabled in production', async () => {
      const middleware = new RateLimitMiddleware() as any;
      middleware.isProduction = true;
      middleware.failOpen = false;
      middleware.distributedDisabledUntil = 0;
      middleware.distributedLimiters.set('default', {
        limit: jest.fn().mockRejectedValue(new Error('upstash down hard')),
      });

      const req: any = { originalUrl: '/api/anything', headers: {}, ip: '10.0.0.3', socket: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);

      expect(res.status).toHaveBeenCalledWith(503);
      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({ statusCode: 503, message: 'Rate limiting backend unavailable' }),
      );
      expect(next).not.toHaveBeenCalled();
    });

    it('times out distributed limiter requests and falls back to local mode', async () => {
      const middleware = new RateLimitMiddleware() as any;
      middleware.limiterTimeoutMs = 5;
      middleware.distributedDisabledUntil = 0;
      middleware.distributedLimiters.set('default', {
        limit: jest.fn(() => new Promise(() => {})),
      });

      const req: any = { originalUrl: '/api/anything', headers: {}, ip: '10.0.0.4', socket: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);

      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
      expect(next).toHaveBeenCalled();
    });

    it('uses authUserId and unknown fallbacks for request identifier', async () => {
      const middleware = new RateLimitMiddleware() as any;
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(
        { originalUrl: '/api/anything', headers: {}, user: { authUserId: 'auth-only-1' }, socket: {} } as any,
        res,
        next,
      );
      await middleware.use(
        { originalUrl: '/api/anything', headers: {}, ip: undefined, socket: { remoteAddress: undefined } } as any,
        res,
        next,
      );

      const keys = Array.from((middleware.store as Map<string, unknown>).keys());
      expect(keys.some((k) => k.endsWith(':auth-only-1'))).toBe(true);
      expect(keys.some((k) => k.endsWith(':unknown'))).toBe(true);
    });

    it('SECURITY: spoofed X-Forwarded-For does not bypass rate limit — req.ip is authoritative', async () => {
      const middleware = new RateLimitMiddleware();
      const makeReq = (spoofedIp: string) => ({
        originalUrl: '/api/individual/auth/signin',
        ip: '10.0.0.1',
        socket: {},
        headers: { 'x-forwarded-for': spoofedIp },
      } as any);
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      // Send 13 requests all from the same real IP but rotating spoofed X-Forwarded-For
      for (let i = 0; i < 13; i++) {
        await middleware.use(makeReq(`1.2.3.${i % 255}`), res, next);
      }

      // If X-Forwarded-For were trusted, each different IP would reset the counter → never 429
      // Since we use req.ip as the real identifier, the sensitive-route limit (12) must be hit
      expect(res.status).toHaveBeenCalledWith(429);
    });

    it('trims oldest entries and logs cleanup details under memory pressure', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
      const debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => undefined);
      const middleware = new RateLimitMiddleware() as any;
      middleware.maxInMemoryEntries = 10;

      const now = Date.now();
      for (let i = 0; i < 120; i++) {
        middleware.store.set(`default:expired-${i}`, { count: 1, resetTime: now - 1000 - i });
      }
      for (let i = 0; i < 15; i++) {
        middleware.store.set(`default:key-${i}`, { count: 1, resetTime: now + 10000 + i });
      }

      middleware.cleanupExpiredEntries();

      expect(middleware.store.size).toBeLessThanOrEqual(13);
      expect(warnSpy).toHaveBeenCalled();
      expect(debugSpy).toHaveBeenCalled();

      warnSpy.mockRestore();
      debugSpy.mockRestore();
    });

    it('throws in production when Upstash credentials are missing outside jest mode', () => {
      const previousJestWorker = process.env.JEST_WORKER_ID;
      const previousNodeEnv = process.env.NODE_ENV;
      const previousRedisUrl = process.env.UPSTASH_REDIS_REST_URL;
      const previousRedisToken = process.env.UPSTASH_REDIS_REST_TOKEN;

      delete process.env.JEST_WORKER_ID;
      process.env.NODE_ENV = 'production';
      delete process.env.UPSTASH_REDIS_REST_URL;
      delete process.env.UPSTASH_REDIS_REST_TOKEN;

      expect(() => new RateLimitMiddleware()).toThrow(
        'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production',
      );

      if (previousJestWorker === undefined) delete process.env.JEST_WORKER_ID;
      else process.env.JEST_WORKER_ID = previousJestWorker;
      if (previousNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = previousNodeEnv;
      if (previousRedisUrl === undefined) delete process.env.UPSTASH_REDIS_REST_URL;
      else process.env.UPSTASH_REDIS_REST_URL = previousRedisUrl;
      if (previousRedisToken === undefined) delete process.env.UPSTASH_REDIS_REST_TOKEN;
      else process.env.UPSTASH_REDIS_REST_TOKEN = previousRedisToken;
    });

    it('clears cleanup timer on module destroy', () => {
      const middleware = new RateLimitMiddleware() as any;
      middleware.cleanupTimerId = setInterval(() => undefined, 10_000);

      middleware.onModuleDestroy();

      expect(middleware.cleanupTimerId).toBeNull();
    });
  });

  describe('SecurityHeadersMiddleware', () => {
    afterEach(() => {
      delete process.env.NODE_ENV;
    });

    it('sets strict headers and no-cache for auth paths', () => {
      process.env.NODE_ENV = 'production';
      const middleware = new SecurityHeadersMiddleware();
      const req: any = { originalUrl: '/api/individual/auth/signin', path: '/api/individual/auth/signin' };
      const res: any = { setHeader: jest.fn() };

      middleware.use(req, res, jest.fn());

      expect(res.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
      expect(res.setHeader).toHaveBeenCalledWith('Strict-Transport-Security', expect.any(String));
      expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', expect.stringContaining('no-store'));
    });

    it('skips CSP for docs routes and does not force auth cache headers on non-auth routes', () => {
      process.env.NODE_ENV = 'development';
      const middleware = new SecurityHeadersMiddleware();
      const req: any = { originalUrl: '/docs', path: '/docs' };
      const res: any = { setHeader: jest.fn() };

      middleware.use(req, res, jest.fn());

      expect(res.setHeader).not.toHaveBeenCalledWith('Content-Security-Policy', expect.any(String));
      expect(res.setHeader).not.toHaveBeenCalledWith('Strict-Transport-Security', expect.any(String));
      expect(res.setHeader).not.toHaveBeenCalledWith('Cache-Control', expect.stringContaining('no-store'));
    });

    it('handles missing originalUrl and path gracefully', () => {
      const middleware = new SecurityHeadersMiddleware();
      const req: any = { originalUrl: undefined, path: undefined };
      const res: any = { setHeader: jest.fn() };

      middleware.use(req, res, jest.fn());

      // Should still set baseline security headers
      expect(res.setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
      expect(res.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
      expect(res.setHeader).toHaveBeenCalledWith('X-XSS-Protection', '0');
      // Should set CSP since path is empty (not /docs)
      expect(res.setHeader).toHaveBeenCalledWith('Content-Security-Policy', expect.any(String));
    });
  });

  describe('CorrelationIdMiddleware', () => {
    it('propagates or creates correlation id and sets response header', () => {
      const middleware = new CorrelationIdMiddleware();
      const req: any = {
        headers: { 'x-correlation-id': 'corr-123' },
        method: 'GET',
        path: '/health',
      };
      const res: any = {
        setHeader: jest.fn(),
        send: jest.fn().mockReturnThis(),
        on: jest.fn(),
        statusCode: 200,
      };
      const next = jest.fn();

      middleware.use(req, res, next);

      expect(req.correlationId).toBe('corr-123');
      expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', 'corr-123');
      expect(next).toHaveBeenCalled();
    });

    it('generates a correlation id when header is absent', () => {
      const middleware = new CorrelationIdMiddleware();
      const req: any = { headers: {}, method: 'GET', path: '/health' };
      const res: any = { setHeader: jest.fn() };
      const next = jest.fn();

      middleware.use(req, res, next);

      expect(typeof req.correlationId).toBe('string');
      expect(req.correlationId.length).toBeGreaterThan(0);
      expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', req.correlationId);
      expect(next).toHaveBeenCalled();
    });
  });

  describe('JwtAuthGuard', () => {
    it('is constructible', () => {
      expect(new JwtAuthGuard()).toBeDefined();
    });

    it('delegates canActivate to parent AuthGuard implementation', () => {
      const guard = new JwtAuthGuard();
      const parent = Object.getPrototypeOf(JwtAuthGuard.prototype);
      const parentSpy = jest.spyOn(parent, 'canActivate').mockReturnValue(true as any);

      const context = {} as ExecutionContext;
      expect(guard.canActivate(context)).toBe(true);
      expect(parentSpy).toHaveBeenCalledWith(context);

      parentSpy.mockRestore();
    });
  });

  describe('Password Complexity DTO Requirements', () => {
    const weakPasswords = ['password', 'Password1', 'pass1!', 'PASS1234!', 'Pass1234'];
    const strongPasswords = ['Pass1234!', 'Str0ng@Pass', 'MyP@ssw0rd', 'Sec#ure99'];

    it.each(weakPasswords)('rejects weak password: "%s"', async (pwd) => {
      const dto = Object.assign(new IndividualSignUpDto(), {
        email: 'test@example.com',
        password: pwd,
        firstName: 'Test',
        lastName: 'User',
      });
      const errors = await validate(dto);
      const passwordErrors = errors.find((e) => e.property === 'password');
      expect(passwordErrors).toBeDefined();
    });

    it.each(strongPasswords)('accepts strong password: "%s"', async (pwd) => {
      const dto = Object.assign(new IndividualSignUpDto(), {
        email: 'test@example.com',
        password: pwd,
        firstName: 'Test',
        lastName: 'User',
      });
      const errors = await validate(dto);
      const passwordErrors = errors.find((e) => e.property === 'password');
      expect(passwordErrors).toBeUndefined();
    });

    it('enforces minimum 8 characters', async () => {
      const shortDto = Object.assign(new IndividualSignUpDto(), {
        email: 'test@example.com',
        password: 'Ab1!',
        firstName: 'Test',
        lastName: 'User',
      });
      const shortErrors = await validate(shortDto);
      expect(shortErrors.find((e) => e.property === 'password')).toBeDefined();

      const validDto = Object.assign(new IndividualSignUpDto(), {
        email: 'test@example.com',
        password: 'Ab1!12345',
        firstName: 'Test',
        lastName: 'User',
      });
      const validErrors = await validate(validDto);
      expect(validErrors.find((e) => e.property === 'password')).toBeUndefined();
    });
  });
});
