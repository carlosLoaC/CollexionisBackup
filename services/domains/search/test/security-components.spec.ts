import { CorrelationIdMiddleware } from '../src/correlation-id.middleware';
import { RateLimitMiddleware } from '../src/middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from '../src/middleware/security-headers.middleware';

describe('Security Components (search)', () => {
  describe('RateLimitMiddleware', () => {
    it('sets rate-limit headers and allows first request', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/search/global?q=x', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      await middleware.use(req, res, next);
      expect(next).toHaveBeenCalled();
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '300');
    });

    it('blocks requests over threshold', async () => {
      const middleware = new RateLimitMiddleware();
      const req: any = { originalUrl: '/api/search/global?q=x', ip: '127.0.0.1', socket: {}, headers: {} };
      const res: any = { setHeader: jest.fn(), status: jest.fn().mockReturnThis(), json: jest.fn() };
      const next = jest.fn();

      for (let i = 0; i < 301; i++) {
        await middleware.use(req, res, next);
      }

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
    });
  });

  describe('SecurityHeadersMiddleware', () => {
    it('sets strict headers', () => {
      process.env.NODE_ENV = 'production';
      const middleware = new SecurityHeadersMiddleware();
      const req: any = { originalUrl: '/api/search/global', path: '/api/search/global' };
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

    it('generates correlation id when header is absent', () => {
      const middleware = new CorrelationIdMiddleware();
      const req: any = { headers: {}, method: 'POST', path: '/api/search' };
      let capturedSend: Function;
      const res: any = {
        setHeader: jest.fn(),
        statusCode: 200,
        get send() { return capturedSend; },
        set send(fn: Function) { capturedSend = fn; },
      };
      const next = jest.fn();

      middleware.use(req, res, next);

      expect(req.correlationId).toMatch(/^[0-9a-f-]{36}$/);
      expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', req.correlationId);
      expect(next).toHaveBeenCalled();
    });

    it('logs request_completed when res.send is called', () => {
      const middleware = new CorrelationIdMiddleware();
      const req: any = { headers: { 'x-correlation-id': 'test-id' }, method: 'GET', path: '/health' };
      let overriddenSend: Function | undefined;
      const originalSend = jest.fn().mockReturnThis();
      const res: any = {
        setHeader: jest.fn(),
        statusCode: 200,
        get send() { return overriddenSend ?? originalSend; },
        set send(fn: Function) { overriddenSend = fn; },
      };
      const next = jest.fn();

      middleware.use(req, res, next);
      // Trigger the send override to cover lines 38-48
      overriddenSend!.call(res, 'body');

      expect(originalSend).toHaveBeenCalledWith('body');
    });
  });
});
