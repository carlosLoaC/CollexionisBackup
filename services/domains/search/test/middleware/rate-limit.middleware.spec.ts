import { RateLimitMiddleware } from '../../src/middleware/rate-limit.middleware';

describe('RateLimitMiddleware', () => {
  const makeRes = () => ({
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  });

  const makeReq = (overrides: Record<string, unknown> = {}) => ({
    originalUrl: '/api/search/global?q=alpha',
    path: '/api/search/global',
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.2' },
    headers: {},
    ...overrides,
  });

  const originalEnv = process.env;

  beforeEach(() => {
    jest.resetModules();
    jest.clearAllMocks();
    process.env = { ...originalEnv };
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;
    delete process.env.NODE_ENV;
    delete process.env.JEST_WORKER_ID;
  });

  afterAll(() => {
    process.env = originalEnv;
  });

  it('skips rate limit for health/docs/metrics endpoints', async () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();

    await middleware.use(makeReq({ originalUrl: '/health', path: '/health' }) as any, makeRes() as any, next);
    await middleware.use(makeReq({ originalUrl: '/metrics', path: '/metrics' }) as any, makeRes() as any, next);
    await middleware.use(makeReq({ originalUrl: '/docs', path: '/docs' }) as any, makeRes() as any, next);

    expect(next).toHaveBeenCalledTimes(3);
  });

  it('applies local in-memory policy and emits rate headers', async () => {
    const middleware = new RateLimitMiddleware();
    const res = makeRes();
    const next = jest.fn();

    await middleware.use(makeReq() as any, res as any, next);

    expect(next).toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '300');
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', '299');
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Reset', expect.any(String));
  });

  it('returns 429 with retry-after when local threshold is exceeded', async () => {
    const middleware = new RateLimitMiddleware();
    const req = makeReq();
    const res = makeRes();
    const next = jest.fn();

    for (let i = 0; i < 301; i++) {
      await middleware.use(req as any, res as any, next);
    }

    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 429, message: expect.stringContaining('Too many requests') }),
    );
  });

  it('uses x-actor-id header as identifier key when available', async () => {
    const middleware = new RateLimitMiddleware();
    const res = makeRes();

    await middleware.use(
      makeReq({ ip: '8.8.8.8', headers: { 'x-actor-id': 'user-123', 'x-forwarded-for': '9.9.9.9' } }) as any,
      res as any,
      jest.fn(),
    );

    const store = (middleware as any).store as Map<string, unknown>;
    const keys = Array.from(store.keys());
    expect(keys.some((k) => k.endsWith(':user-123'))).toBe(true);
  });

  it('falls back to socket remoteAddress when ip is not set (x-forwarded-for ignored) and falls through to unknown', async () => {
    const middleware = new RateLimitMiddleware();

    await middleware.use(
      makeReq({ headers: { 'x-forwarded-for': '10.0.0.1, 10.0.0.2' }, ip: undefined }) as any,
      makeRes() as any,
      jest.fn(),
    );
    await middleware.use(
      makeReq({ headers: {}, ip: undefined, socket: { remoteAddress: undefined } }) as any,
      makeRes() as any,
      jest.fn(),
    );

    const store = (middleware as any).store as Map<string, unknown>;
    const keys = Array.from(store.keys());
    expect(keys.some((k) => k.endsWith(':127.0.0.2'))).toBe(true);
    expect(keys.some((k) => k.endsWith(':unknown'))).toBe(true);
  });

  it('SECURITY: spoofed x-forwarded-for does not bypass rate limit (uses req.ip instead)', async () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();
    const res = makeRes();

    // 301 requests all from the same real IP, but each with a different spoofed x-forwarded-for
    for (let i = 0; i < 301; i++) {
      const req = makeReq({
        ip: '10.0.0.1',
        socket: { remoteAddress: '10.0.0.1' },
        headers: { 'x-forwarded-for': `192.168.1.${i % 256}` },
      });
      await middleware.use(req as any, res as any, next);
    }

    expect(res.status).toHaveBeenCalledWith(429);
  });

  it('uses distributed limiter path and forwards success headers', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = {
      limit: jest.fn().mockResolvedValue({
        success: true,
        limit: 300,
        remaining: 299,
        reset: Date.now() + 10_000,
      }),
    };

    const res = makeRes();
    const next = jest.fn();
    await middleware.use(makeReq() as any, res as any, next);

    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'distributed');
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '300');
    expect(next).toHaveBeenCalled();
  });

  it('returns 429 on distributed limiter deny response', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = {
      limit: jest.fn().mockResolvedValue({
        success: false,
        limit: 300,
        remaining: 0,
        reset: Date.now() + 5_000,
      }),
    };

    const res = makeRes();
    const next = jest.fn();
    await middleware.use(makeReq() as any, res as any, next);

    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
    expect(res.status).toHaveBeenCalledWith(429);
    expect(next).not.toHaveBeenCalled();
  });

  it('falls back to local limiter when distributed fails in fail-open mode', async () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = { limit: jest.fn().mockRejectedValue(new Error('upstash down')) };
    middleware.isProduction = true;
    middleware.failOpen = true;

    const res = makeRes();
    const next = jest.fn();
    await middleware.use(makeReq() as any, res as any, next);

    expect(next).toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
    expect(middleware.distributedDisabledUntil).toBeGreaterThan(Date.now());
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('returns 503 when distributed fails in fail-closed production mode', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = { limit: jest.fn().mockRejectedValue(new Error('upstash down')) };
    middleware.isProduction = true;
    middleware.failOpen = false;

    const res = makeRes();
    const next = jest.fn();
    await middleware.use(makeReq() as any, res as any, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 503, message: 'Rate limiting backend unavailable' }),
    );
    expect(next).not.toHaveBeenCalled();
  });

  it('times out distributed limiter promises based on configured timeout', async () => {
    jest.useFakeTimers();
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiterTimeoutMs = 5;

    const timeoutPromise = middleware.limitWithTimeout(
      { limit: jest.fn(() => new Promise(() => undefined)) },
      'default:key',
    );
    const assertion = expect(timeoutPromise).rejects.toThrow('Upstash ratelimit timed out after 5ms');
    await jest.advanceTimersByTimeAsync(10);

    await assertion;
    jest.useRealTimers();
  });

  it('cleans expired entries and trims oldest keys when store exceeds max', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const middleware = new RateLimitMiddleware() as any;

    middleware.maxInMemoryEntries = 10;

    const now = Date.now();
    for (let i = 0; i < 12; i++) {
      middleware.store.set(`default:key-${i}`, { count: 1, resetTime: now + 10_000 + i });
    }
    middleware.store.set('default:expired', { count: 1, resetTime: now - 1_000 });

    middleware.cleanupExpiredEntries();

    expect(middleware.store.has('default:expired')).toBe(false);
    expect(middleware.store.size).toBeLessThanOrEqual(10);
    expect(warnSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
  });

  it('logs debug when cleanup removes more than 100 expired entries', () => {
    const debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => undefined);
    const middleware = new RateLimitMiddleware() as any;

    const now = Date.now();
    for (let i = 0; i < 120; i++) {
      middleware.store.set(`default:expired-${i}`, { count: 1, resetTime: now - 1_000 - i });
    }

    middleware.cleanupExpiredEntries();

    expect(middleware.store.size).toBe(0);
    expect(debugSpy).toHaveBeenCalled();

    debugSpy.mockRestore();
  });

  it('throws in production when upstash credentials are missing', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.JEST_WORKER_ID;
    delete process.env.UPSTASH_REDIS_REST_URL;
    delete process.env.UPSTASH_REDIS_REST_TOKEN;

    expect(() => new RateLimitMiddleware()).toThrow(
      'UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN are required in production',
    );
  });

  it('initializes distributed limiter and cleanup timer outside test mode', () => {
    process.env.NODE_ENV = 'production';
    delete process.env.JEST_WORKER_ID;
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token-123';

    const middleware = new RateLimitMiddleware() as any;

    expect(middleware.limiter).toBeDefined();
    expect(middleware.cleanupTimerId).not.toBeNull();

    middleware.onModuleDestroy();
    expect(middleware.cleanupTimerId).toBeNull();
  });

  it('executes periodic cleanup callback when timer ticks outside test mode', async () => {
    jest.useFakeTimers();
    process.env.NODE_ENV = 'production';
    delete process.env.JEST_WORKER_ID;
    process.env.UPSTASH_REDIS_REST_URL = 'https://upstash.example';
    process.env.UPSTASH_REDIS_REST_TOKEN = 'token-123';

    const middleware = new RateLimitMiddleware() as any;
    const cleanupSpy = jest.spyOn(middleware, 'cleanupExpiredEntries');

    await jest.advanceTimersByTimeAsync(60_000);

    expect(cleanupSpy).toHaveBeenCalled();

    middleware.onModuleDestroy();
    jest.useRealTimers();
  });

  it('destroys cleanup timer safely', () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.cleanupTimerId = setInterval(() => undefined, 1000);

    middleware.onModuleDestroy();

    expect(middleware.cleanupTimerId).toBeNull();
  });
});
