import type { NextFunction, Request, Response } from 'express';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';

describe('Security Components (ads)', () => {
  describe('RateLimitMiddleware', () => {
    it('SECURITY: spoofed x-forwarded-for does not bypass rate limit', async () => {
      const middleware = new RateLimitMiddleware();
      const res = {
        setHeader: jest.fn(),
        status: jest.fn().mockReturnThis(),
        json: jest.fn(),
      } as unknown as Response;
      const next = jest.fn();

      for (let i = 0; i < 301; i += 1) {
        const req = {
          originalUrl: '/api/ads/events/impression',
          ip: '10.0.0.1',
          socket: { remoteAddress: '10.0.0.1' },
          headers: { 'x-forwarded-for': `192.168.10.${i % 256}` },
        } as unknown as Request;
        await middleware.use(req, res, next as unknown as NextFunction);
      }

      expect(res.status).toHaveBeenCalledWith(429);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({ statusCode: 429 }));
    });
  });
});
