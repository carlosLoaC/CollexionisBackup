import { RateLimitMiddleware } from '../../src/middleware/rate-limit.middleware';

describe('RateLimitMiddleware', () => {
  let warnSpy: jest.SpyInstance;

  beforeEach(() => {
    warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.NODE_ENV;
    delete process.env.UPSTASH_RATELIMIT_FAIL_OPEN;
    warnSpy.mockRestore();
  });

  it('bypasses health/docs/metrics routes', async () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();

    const res = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as any;

    await middleware.use({ originalUrl: '/health', headers: {} } as any, res, next);
    expect(next).toHaveBeenCalled();
  });

  it('uses in-memory limiter and blocks after limit', async () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();

    const req = {
      originalUrl: '/wiki/admin/suggestions',
      path: '/wiki/admin/suggestions',
      headers: {},
      ip: '10.0.0.5',
      socket: { remoteAddress: '10.0.0.5' },
    } as any;

    const res = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as any;

    (middleware as any).defaultPolicy.maxRequests = 1;
    (middleware as any).defaultPolicy.windowMs = 60_000;

    await middleware.use(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);

    await middleware.use(req, res, next);
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({
        statusCode: 429,
      }),
    );
  });

  it('extracts identifier from x-actor-id and ignores x-forwarded-for', () => {
    const middleware = new RateLimitMiddleware() as any;

    const fromUser = middleware.getIdentifier({
      headers: { 'x-actor-id': 'user-1' },
      socket: {},
    });

    const fromForwarded = middleware.getIdentifier({
      headers: { 'x-forwarded-for': '20.0.0.1, 30.0.0.1' },
      ip: '10.10.10.10',
      socket: {},
    });

    expect(fromUser).toBe('user-1');
    expect(fromForwarded).toBe('10.10.10.10');
  });

  it('uses distributed limiter on success', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = {
      limit: jest.fn().mockResolvedValue({ success: true, limit: 10, remaining: 8, reset: Date.now() + 1000 }),
    };

    const next = jest.fn();
    const req = { originalUrl: '/wiki/admin', path: '/wiki/admin', headers: {}, ip: '1.1.1.1', socket: {} } as any;
    const res = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as any;

    await middleware.use(req, res, next);

    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'distributed');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('returns 429 when distributed limiter rejects request', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = {
      limit: jest.fn().mockResolvedValue({ success: false, limit: 10, remaining: 0, reset: Date.now() + 2500 }),
    };

    const next = jest.fn();
    const req = { originalUrl: '/wiki/admin', path: '/wiki/admin', headers: {}, ip: '1.1.1.1', socket: {} } as any;
    const res = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as any;

    await middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });

  it('falls back to in-memory when distributed limiter fails in fail-open mode', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = {
      limit: jest.fn().mockRejectedValue(new Error('upstash down')),
    };
    middleware.isProduction = true;
    middleware.failOpen = true;

    const next = jest.fn();
    const req = { originalUrl: '/wiki/admin', path: '/wiki/admin', headers: {}, ip: '1.1.1.1', socket: {} } as any;
    const res = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as any;

    await middleware.use(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(warnSpy).toHaveBeenCalled();
    expect(middleware.distributedDisabledUntil).toBeGreaterThan(Date.now());
  });

  it('returns 503 when distributed limiter fails in fail-closed production mode', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = {
      limit: jest.fn().mockRejectedValue(new Error('upstash down')),
    };
    middleware.isProduction = true;
    middleware.failOpen = false;

    const next = jest.fn();
    const req = { originalUrl: '/wiki/admin', path: '/wiki/admin', headers: {}, ip: '1.1.1.1', socket: {} } as any;
    const res = {
      setHeader: jest.fn(),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as any;

    await middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(next).not.toHaveBeenCalled();
  });

  it('throttles repeated limiter error logs', () => {
    const middleware = new RateLimitMiddleware() as any;

    middleware.logLimiterError(new Error('first'));
    middleware.logLimiterError(new Error('second'));

    expect(warnSpy).toHaveBeenCalledTimes(1);
  });

  it('clears cleanup timer on destroy', () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.cleanupTimerId = setInterval(() => undefined, 1000);
    const clearSpy = jest.spyOn(global, 'clearInterval');

    middleware.onModuleDestroy();

    expect(clearSpy).toHaveBeenCalled();
    expect(middleware.cleanupTimerId).toBeNull();
    clearSpy.mockRestore();
  });

  it('cleans up expired entries and trims oversized store', () => {
    const middleware = new RateLimitMiddleware() as any;
    const now = Date.now();

    middleware.maxInMemoryEntries = 20;

    for (let i = 0; i < 30; i += 1) {
      middleware.store.set(`k-${i}`, { count: 1, resetTime: now + i });
    }

    middleware.store.set('expired', { count: 1, resetTime: now - 1000 });
    const sizeBeforeCleanup = middleware.store.size;

    middleware.cleanupExpiredEntries();

    expect(middleware.store.has('expired')).toBe(false);
    expect(middleware.store.size).toBeLessThan(sizeBeforeCleanup);
  });
});
