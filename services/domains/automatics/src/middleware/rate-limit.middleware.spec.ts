import { RateLimitMiddleware } from './rate-limit.middleware';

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

    const req: any = { originalUrl: '/automatics', path: '/automatics', headers: {}, ip: '10.0.0.1', socket: {} };
    const next = jest.fn();

    const res1 = mkRes();
    await middleware.use(req, res1, next);
    expect(res1.headers['X-RateLimit-Mode']).toBe('local');
    expect(next).toHaveBeenCalledTimes(1);

    const res2 = mkRes();
    await middleware.use(req, res2, next);
    expect(res2.status).toHaveBeenCalledWith(429);
  });

  it('falls back to local when distributed limiter fails in fail-open mode', async () => {
    const middleware: any = new RateLimitMiddleware();
    middleware.limiter = { limit: jest.fn().mockRejectedValue(new Error('redis-down')) };
    middleware.failOpen = true;
    middleware.isProduction = false;
    middleware.distributedDisabledUntil = 0;

    const next = jest.fn();
    const res = mkRes();
    await middleware.use({ originalUrl: '/automatics', path: '/automatics', headers: {}, ip: '10.0.0.1', socket: {} } as any, res, next);

    expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Mode', 'local');
    expect(next).toHaveBeenCalled();
  });

  it('returns 503 when distributed limiter fails and fail-open is disabled in production', async () => {
    const middleware: any = new RateLimitMiddleware();
    middleware.limiter = { limit: jest.fn().mockRejectedValue(new Error('redis-down')) };
    middleware.failOpen = false;
    middleware.isProduction = true;
    middleware.distributedDisabledUntil = 0;

    const res = mkRes();
    const next = jest.fn();
    await middleware.use({ originalUrl: '/automatics', path: '/automatics', headers: {}, ip: '10.0.0.1', socket: {} } as any, res, next);

    expect(res.status).toHaveBeenCalledWith(503);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 503 }));
  });
});
