import type { NextFunction, Request, Response } from 'express';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';

describe('Security Components (notifications)', () => {
  describe('RateLimitMiddleware', () => {
    it('sets rate-limit headers and allows first request', async () => {
      const middleware = new RateLimitMiddleware();
      const req = {
        originalUrl: '/api/notifications',
        ip: '127.0.0.1',
        socket: { remoteAddress: '127.0.0.1' },
        headers: {},
      } as unknown as Request;
      const res = {
        setHeader: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      } as unknown as Response;
      const next = jest.fn();

      await middleware.use(req, res, next as unknown as NextFunction);
      expect(next).toHaveBeenCalled();
      expect(res.setHeader).toHaveBeenCalledWith('X-RateLimit-Limit', '300');
    });

    it('blocks requests over threshold', async () => {
      const middleware = new RateLimitMiddleware();
      const req = {
        originalUrl: '/api/notifications',
        ip: '127.0.0.1',
        socket: { remoteAddress: '127.0.0.1' },
        headers: {},
      } as unknown as Request;
      const res = {
        setHeader: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      } as unknown as Response;
      const next = jest.fn();

      for (let i = 0; i < 301; i += 1) {
        await middleware.use(req, res, next as unknown as NextFunction);
      }

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
    });
  });

  describe('SecurityHeadersMiddleware', () => {
    it('sets strict headers', () => {
      process.env.NODE_ENV = 'production';
      const middleware = new SecurityHeadersMiddleware();
      const req = { originalUrl: '/api/notifications', path: '/api/notifications' } as unknown as Request;
      const res = { setHeader: jest.fn() } as unknown as Response;

      middleware.use(req, res, jest.fn() as unknown as NextFunction);

      expect(res.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
      expect(res.setHeader).toHaveBeenCalledWith('Strict-Transport-Security', expect.any(String));
      expect(res.setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store');
    });
  });

  describe('CorrelationIdMiddleware', () => {
    it('propagates correlation id', () => {
      const middleware = new CorrelationIdMiddleware();
      const req = {
        headers: { 'x-correlation-id': 'corr-123' },
        method: 'GET',
        path: '/health',
      } as unknown as Request;
      const res = {
        setHeader: jest.fn(),
        send: jest.fn().mockReturnThis(),
        on: jest.fn(),
        statusCode: 200,
      } as unknown as Response;
      const next = jest.fn();

      middleware.use(req as Request & { correlationId?: string }, res, next as unknown as NextFunction);
      expect((req as Request & { correlationId?: string }).correlationId).toBe('corr-123');
      expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', 'corr-123');
      expect(next).toHaveBeenCalled();
    });
  });

  describe('SECURITY: X-Forwarded-For spoofing', () => {
    it('spoofed x-forwarded-for does not bypass rate limit (uses req.ip instead)', async () => {
      const middleware = new RateLimitMiddleware();
      const next = jest.fn();
      const res = {
        setHeader: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      } as unknown as Response;

      // 301 requests all from the same real IP, but each with a different spoofed x-forwarded-for
      for (let i = 0; i < 301; i++) {
        const req = {
          originalUrl: '/api/notifications',
          ip: '10.0.0.1',
          socket: { remoteAddress: '10.0.0.1' },
          headers: { 'x-forwarded-for': `192.168.1.${i % 256}` },
        } as unknown as Request;
        await middleware.use(req, res, next as unknown as NextFunction);
      }

      // All 301 requests from the same real IP must eventually hit 429
      expect(res.status).toHaveBeenCalledWith(429);
    });
  });
});
