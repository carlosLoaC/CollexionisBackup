import { RateLimitMiddleware } from '../../src/middleware/rate-limit.middleware';

describe('RateLimitMiddleware', () => {
  const makeRes = () => ({
    setHeader: jest.fn(),
    status: jest.fn().mockReturnThis(),
    json: jest.fn(),
  });

  const makeReq = (overrides: Record<string, unknown> = {}) => ({
    originalUrl: '/api/inventory/user-items?x=1',
    path: '/api/inventory/user-items',
    ip: '127.0.0.1',
    socket: { remoteAddress: '127.0.0.2' },
    headers: {},
    ...overrides,
  });

  const originalEnv = process.env;

  beforeEach(() => {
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

  it('skips health/docs/metrics endpoints', async () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();

    await middleware.use(makeReq({ originalUrl: '/health', path: '/health' }) as any, makeRes() as any, next);
    await middleware.use(makeReq({ originalUrl: '/metrics', path: '/metrics' }) as any, makeRes() as any, next);
    await middleware.use(makeReq({ originalUrl: '/docs', path: '/docs' }) as any, makeRes() as any, next);

    expect(next).toHaveBeenCalledTimes(3);
  });

  it('enforces local in-memory policy and emits headers', async () => {
    const middleware = new RateLimitMiddleware();
    const res = makeRes();

    await middleware.use(makeReq() as any, res as any, jest.fn());

    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '300');
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Remaining', '299');
  });

  it('returns 429 once threshold is exceeded', async () => {
    const middleware = new RateLimitMiddleware();
    const req = makeReq();
    const res = makeRes();

    for (let i = 0; i < 301; i++) {
      await middleware.use(req as any, res as any, jest.fn());
    }

    expect(res.setHeader).toHaveBeenCalledWith('Retry-After', expect.any(String));
    expect(res.status).toHaveBeenCalledWith(429);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
  });

  it('uses x-actor-id first, then socket address (not x-forwarded-for) and unknown fallback', async () => {
    const middleware = new RateLimitMiddleware();

    await middleware.use(
      makeReq({ headers: { 'x-forwarded-for': '10.0.0.1', 'x-actor-id': 'actor-header-id' } }) as any,
      makeRes() as any,
      jest.fn(),
    );
    await middleware.use(
      makeReq({ headers: { 'x-forwarded-for': '11.0.0.1, 11.0.0.2' }, ip: undefined }) as any,
      makeRes() as any,
      jest.fn(),
    );
    await middleware.use(
      makeReq({ headers: {}, ip: undefined, socket: { remoteAddress: undefined } }) as any,
      makeRes() as any,
      jest.fn(),
    );

    const keys = Array.from(((middleware as any).store as Map<string, unknown>).keys());
    expect(keys.some((k) => k.endsWith(':actor-header-id'))).toBe(true);
    expect(keys.some((k) => k.endsWith(':127.0.0.2'))).toBe(true);
    expect(keys.some((k) => k.endsWith(':unknown'))).toBe(true);
  });

  it('supports distributed allow and deny outcomes', async () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.limiter = {
      limit: jest
        .fn()
        .mockResolvedValueOnce({ success: true, limit: 300, remaining: 299, reset: Date.now() + 10_000 })
        .mockResolvedValueOnce({ success: false, limit: 300, remaining: 0, reset: Date.now() + 5_000 }),
    };

    const allowRes = makeRes();
    const denyRes = makeRes();
    const next = jest.fn();

    await middleware.use(makeReq() as any, allowRes as any, next);
    await middleware.use(makeReq() as any, denyRes as any, next);

    expect(allowRes.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'distributed');
    expect(denyRes.status).toHaveBeenCalledWith(429);
  });

  it('falls back to local when distributed fails in fail-open mode', async () => {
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
    expect(next).not.toHaveBeenCalled();
  });

  it('times out distributed limiter when promise hangs', async () => {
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

  it('cleans and trims store on pressure and logs cleanup debug for many removals', () => {
    const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => undefined);
    const debugSpy = jest.spyOn(console, 'debug').mockImplementation(() => undefined);
    const middleware = new RateLimitMiddleware() as any;
    middleware.maxInMemoryEntries = 10;

    const now = Date.now();
    for (let i = 0; i < 120; i++) {
      middleware.store.set(`default:expired-${i}`, { count: 1, resetTime: now - 1000 - i });
    }
    for (let i = 0; i < 12; i++) {
      middleware.store.set(`default:key-${i}`, { count: 1, resetTime: now + 10000 + i });
    }

    middleware.cleanupExpiredEntries();

    expect(middleware.store.size).toBeLessThanOrEqual(10);
    expect(warnSpy).toHaveBeenCalled();
    expect(debugSpy).toHaveBeenCalled();

    warnSpy.mockRestore();
    debugSpy.mockRestore();
  });

  it('destroys cleanup timer safely', () => {
    const middleware = new RateLimitMiddleware() as any;
    middleware.cleanupTimerId = setInterval(() => undefined, 1000);

    middleware.onModuleDestroy();

    expect(middleware.cleanupTimerId).toBeNull();
  });
});
