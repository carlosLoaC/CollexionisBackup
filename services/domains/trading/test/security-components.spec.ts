import { CorrelationIdMiddleware } from '../src/correlation-id.middleware';
import { RateLimitMiddleware } from '../src/middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from '../src/middleware/security-headers.middleware';

describe('Security Components (trading)', () => {
  describe('RateLimitMiddleware', () => {
    it('sets rate-limit headers and allows first request', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/offers/received?userId=u1', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '300');
    });

    it('blocks requests over threshold', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/offers/received?userId=u1', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      for (let i = 0; i < 301; i++) {
        await middleware.use(req, res, next);
      }

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
    });

    it('prunes oldest local entries instead of clearing all state on overflow', () => {
      const middleware = new RateLimitMiddleware() as any;
      middleware.maxStoreEntries = 3;
      middleware.pruneBatchSize = 1;
      const futureBase = Date.now() + 60_000;

      middleware.store.set('oldest', { count: 1, resetTime: futureBase + 10 });
      middleware.store.set('middle', { count: 1, resetTime: futureBase + 20 });
      middleware.store.set('newer', { count: 1, resetTime: futureBase + 30 });
      middleware.store.set('newest', { count: 1, resetTime: futureBase + 40 });

      middleware.cleanupExpiredEntries();

      expect(middleware.store.has('oldest')).toBe(false);
      expect(middleware.store.has('middle')).toBe(true);
      expect(middleware.store.has('newer')).toBe(true);
      expect(middleware.store.has('newest')).toBe(true);
    });
  });

  describe('SecurityHeadersMiddleware', () => {
    it('sets strict headers', () => {
      process.env.NODE_ENV = 'production';
      const middleware = new SecurityHeadersMiddleware();
      const req: any = { originalUrl: '/api/offers/received', path: '/api/offers/received' };
      const res: any = { setHeader: jest.fn() };

      middleware.use(req, res, jest.fn());

      expect(res.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
      expect(res.setHeader).toHaveBeenCalledWith('Strict-Transport-Security', expect.any(String));
      expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    });
  });

  describe('CorrelationIdMiddleware', () => {
    it('propagates correlation id', () => {
      const middleware = new CorrelationIdMiddleware();
      const req: any = { headers: { 'x-correlation-id': 'corr-123' }, method: 'GET', path: '/health' };
      const res: any = { setHeader: jest.fn(), send: jest.fn().mockReturnThis(), on: jest.fn(), statusCode: 200 };
      const next = jest.fn();

      middleware.use(req, res, next);
      expect(req.correlationId).toBe('corr-123');
      expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', 'corr-123');
      expect(next).toHaveBeenCalled();
    });

    it('generates a correlation id when the header is missing', () => {
      const middleware = new CorrelationIdMiddleware();
      const req: any = { headers: {}, method: 'POST', path: '/offers' };
      let overriddenSend: ((data: unknown) => unknown) | undefined;
      const res: any = {
        setHeader: jest.fn(),
        statusCode: 201,
        get send() {
          return overriddenSend;
        },
        set send(fn: (data: unknown) => unknown) {
          overriddenSend = fn;
        },
      };

      middleware.use(req, res, jest.fn());

      expect(req.correlationId).toMatch(/^[0-9a-f-]{36}$/i);
      expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', req.correlationId);
    });

    it('wraps res.send to emit completion log and preserve original send', () => {
      const middleware = new CorrelationIdMiddleware();
      const req: any = { headers: { 'x-correlation-id': 'corr-finish' }, method: 'GET', path: '/health' };
      const originalSend = jest.fn().mockReturnValue('sent');
      let wrappedSend: ((data: unknown) => unknown) | undefined;
      const res: any = {
        setHeader: jest.fn(),
        statusCode: 200,
        get send() {
          return wrappedSend ?? originalSend;
        },
        set send(fn: (data: unknown) => unknown) {
          wrappedSend = fn;
        },
      };

      middleware.use(req, res, jest.fn());

      expect(wrappedSend).toBeDefined();
      expect(wrappedSend?.call(res, { ok: true })).toBe('sent');
      expect(originalSend).toHaveBeenCalledWith({ ok: true });
    });
  });
});
