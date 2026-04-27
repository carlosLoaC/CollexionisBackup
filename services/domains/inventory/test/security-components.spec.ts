import { CorrelationIdMiddleware } from '../src/correlation-id.middleware';
import { RateLimitMiddleware } from '../src/middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from '../src/middleware/security-headers.middleware';

describe('Security Components (inventory)', () => {
  describe('RateLimitMiddleware', () => {
    it('sets rate-limit headers and allows first request', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/inventory/user-collections?userId=u1', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '300');
    });

    it('blocks requests over threshold', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/inventory/user-collections?userId=u1', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      for (let i = 0; i < 301; i++) {
        await middleware.use(req, res, next);
      }

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
    });

    it('SECURITY: spoofed X-Forwarded-For does not bypass rate limit — req.ip is authoritative', async () => {
      const middleware = new RateLimitMiddleware();
      const makeReq = (spoofedIp: string) => ({
        originalUrl: '/api/inventory/user-items',
        ip: '10.0.0.1',
        socket: {},
        headers: { 'x-forwarded-for': spoofedIp },
      } as any);
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      for (let i = 0; i < 301; i++) {
        await middleware.use(makeReq(`1.2.3.${i % 255}`), res, next);
      }

      expect(res.status).toHaveBeenCalledWith(429);
    });
  });

  describe('SecurityHeadersMiddleware', () => {
    it('sets strict headers', () => {
      process.env.NODE_ENV = 'production';
      const middleware = new SecurityHeadersMiddleware();
      const req: any = { originalUrl: '/api/inventory/user-collections', path: '/api/inventory/user-collections' };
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
  });
});
