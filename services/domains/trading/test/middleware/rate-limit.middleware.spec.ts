import { RateLimitMiddleware } from '../../src/middleware/rate-limit.middleware';

describe('RateLimitMiddleware', () => {
  const mkRes = () => {
    const headers: Record<string, string> = {};
    return {
      headers,
      setHeader: jest.fn((k: string, v: string) => {
        headers[k] = String(v);
      }),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as any;
  };

  it('skips health/metrics/docs paths', async () => {
    const middleware = new RateLimitMiddleware();
    const next = jest.fn();

    await middleware.use({ originalUrl: '/health', path: '/health', headers: {}, socket: {} } as any, mkRes(), next);
    await middleware.use({ originalUrl: '/metrics', path: '/metrics', headers: {}, socket: {} } as any, mkRes(), next);
    await middleware.use({ originalUrl: '/docs/api', path: '/docs/api', headers: {}, socket: {} } as any, mkRes(), next);

    expect(next).toHaveBeenCalledTimes(3);
  });

  it('uses local limiter and returns 429 after max', async () => {
    const middleware: any = new RateLimitMiddleware();
    middleware.defaultPolicy = { key: 'default', maxRequests: 1, windowMs: 60_000 };

    const req: any = { originalUrl: '/trading', path: '/trading', headers: {}, ip: '10.0.0.1', socket: {} };
    const next = jest.fn();

    const res1 = mkRes();
    await middleware.use(req, res1, next);
    expect(res1.headers['X-RateLimit-Mode']).toBe('local');
    expect(next).toHaveBeenCalledTimes(1);

    const res2 = mkRes();
    await middleware.use(req, res2, next);
    expect(res2.status).toHaveBeenCalledWith(429);
    expect(res2.json).toHaveBeenCalled();
  });

  it('chooses identifier from x-actor-id/ip and ignores x-forwarded-for', () => {
    const middleware: any = new RateLimitMiddleware();

    expect(middleware.getIdentifier({ headers: { 'x-actor-id': 'actor-1' }, ip: '1.1.1.1', socket: {} } as any)).toBe('actor-1');
    expect(
      middleware.getIdentifier({ headers: { 'x-forwarded-for': '9.9.9.9, 8.8.8.8' }, ip: '1.1.1.1', socket: {} } as any),
    ).toBe('1.1.1.1');
    expect(middleware.getIdentifier({ headers: {}, ip: '1.1.1.1', socket: {} } as any)).toBe('1.1.1.1');
  });

  it('cleans up timer on module destroy', () => {
    const middleware: any = new RateLimitMiddleware();
    const fake = setInterval(() => undefined, 1000);
    middleware.cleanupTimerId = fake;

    middleware.onModuleDestroy();

    expect(middleware.cleanupTimerId).toBeNull();
    clearInterval(fake);
  });

  it('handles distributed limiter failure with failOpen=true', async () => {
    const middleware: any = new RateLimitMiddleware();
    middleware.limiter = {
      limit: jest.fn().mockRejectedValue(new Error('Redis unreachable')),
    };
    middleware.failOpen = true;
    middleware.isProduction = false;
    middleware.distributedDisabledUntil = 0;

    const req: any = { originalUrl: '/trading', headers: {}, ip: '10.0.0.1', socket: {} };
    const res = mkRes();
    const next = jest.fn();

    await middleware.use(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
  });

  it('rejects with 503 on distributed limiter failure when failOpen=false', async () => {
    const middleware: any = new RateLimitMiddleware();
    middleware.limiter = {
      limit: jest.fn().mockRejectedValue(new Error('Redis failed')),
    };
    middleware.failOpen = false;
    middleware.isProduction = true;
    middleware.distributedDisabledUntil = 0;

    const req: any = { originalUrl: '/trading', headers: {}, ip: '10.0.0.1', socket: {} };
    const res = mkRes();
    const next = jest.fn();

    await middleware.use(req, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 503 }));
  });

  it('handles cleanup of expired entries from store', () => {
    const middleware: any = new RateLimitMiddleware();
    const now = Date.now();

    middleware.store.set('key1', { count: 5, resetTime: now - 1000 }); // Expired
    middleware.store.set('key2', { count: 3, resetTime: now + 30_000 }); // Valid

    middleware.cleanupExpiredEntries();

    expect(middleware.store.has('key1')).toBe(false);
    expect(middleware.store.has('key2')).toBe(true);
  });

  it('prunes overflow entries when store exceeds maxStoreEntries', () => {
    const middleware: any = new RateLimitMiddleware();
    middleware.maxStoreEntries = 2;
    const now = Date.now();

    middleware.store.set('key1', { count: 1, resetTime: now + 10_000 });
    middleware.store.set('key2', { count: 2, resetTime: now + 20_000 });
    middleware.store.set('key3', { count: 3, resetTime: now + 30_000 });

    middleware.cleanupExpiredEntries();

    expect(middleware.store.size).toBeLessThanOrEqual(middleware.maxStoreEntries);
  });

  it('uses x-actor-id as array when set', () => {
    const middleware: any = new RateLimitMiddleware();

    expect(middleware.getIdentifier({ headers: { 'x-actor-id': ['actor-array'] }, ip: '1.1.1.1', socket: {} } as any)).toBe('actor-array');
  });

  it('falls back to socket.remoteAddress when ip is undefined', () => {
    const middleware: any = new RateLimitMiddleware();

    expect(middleware.getIdentifier({ headers: {}, ip: undefined, socket: { remoteAddress: '2.2.2.2' } } as any)).toBe('2.2.2.2');
  });
});
