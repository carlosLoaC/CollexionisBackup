import { NextFunction, Request, Response } from 'express';
import { RateLimitMiddleware } from '../../src/middleware/rate-limit.middleware';

describe('RateLimitMiddleware', () => {
  const buildContext = (path: string, actorId?: string) => {
    const req = {
      originalUrl: path,
      path,
      ip: '127.0.0.1',
      socket: { remoteAddress: '127.0.0.1' },
      headers: actorId ? { 'x-actor-id': actorId } : {},
    } as unknown as Request;

    const headers: Record<string, string> = {};
    const res = {
      setHeader: jest.fn((name: string, value: string) => {
        headers[name] = value;
      }),
      status: jest.fn().mockReturnThis(),
      json: jest.fn(),
    } as unknown as Response;

    const next = jest.fn() as NextFunction;
    return { req, res, next, headers };
  };

  it('skips health endpoint', () => {
    const middleware = new RateLimitMiddleware();
    const { req, res, next } = buildContext('/health');

    middleware.use(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
  });

  it('adds rate limit headers for standard requests', () => {
    const middleware = new RateLimitMiddleware();
    const { req, res, next, headers } = buildContext('/api/email/templates');

    middleware.use(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(headers['X-RateLimit-Mode']).toBe('local');
    expect(headers['X-RateLimit-Limit']).toBe('180');
    expect(headers['X-RateLimit-Remaining']).toBe('179');
  });

  it('blocks after threshold on sensitive routes', () => {
    const middleware = new RateLimitMiddleware();
    const route = '/api/email/send-verification-code';

    for (let i = 0; i < 30; i++) {
      const ctx = buildContext(route, 'actor-1');
      middleware.use(ctx.req, ctx.res, ctx.next);
      expect(ctx.next).toHaveBeenCalledTimes(1);
    }

    const blocked = buildContext(route, 'actor-1');
    middleware.use(blocked.req, blocked.res, blocked.next);

    expect(blocked.next).not.toHaveBeenCalled();
    expect((blocked.res.status as unknown as jest.Mock)).toHaveBeenCalledWith(429);
    expect(blocked.res.json).toHaveBeenCalledWith(
      expect.objectContaining({ statusCode: 429 }),
    );
  });

  it('SECURITY: spoofed x-forwarded-for does not bypass rate limit', () => {
    const middleware = new RateLimitMiddleware();
    const route = '/api/email/send-verification-code';

    for (let i = 0; i < 30; i++) {
      const ctx = buildContext(route, '');
      (ctx.req as unknown as { ip: string }).ip = '10.0.0.1';
      (ctx.req as unknown as { socket: { remoteAddress: string } }).socket = { remoteAddress: '10.0.0.1' };
      (ctx.req as unknown as { headers: Record<string, string> }).headers = {
        'x-forwarded-for': `172.16.0.${i % 256}`,
      };
      middleware.use(ctx.req, ctx.res, ctx.next);
      expect(ctx.next).toHaveBeenCalledTimes(1);
    }

    const blocked = buildContext(route, '');
    (blocked.req as unknown as { ip: string }).ip = '10.0.0.1';
    (blocked.req as unknown as { socket: { remoteAddress: string } }).socket = { remoteAddress: '10.0.0.1' };
    (blocked.req as unknown as { headers: Record<string, string> }).headers = {
      'x-forwarded-for': '203.0.113.55',
    };
    middleware.use(blocked.req, blocked.res, blocked.next);

    expect(blocked.next).not.toHaveBeenCalled();
    expect((blocked.res.status as unknown as jest.Mock)).toHaveBeenCalledWith(429);
  });
});
