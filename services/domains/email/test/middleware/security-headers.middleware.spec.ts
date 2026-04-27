import { NextFunction, Request, Response } from 'express';
import { SecurityHeadersMiddleware } from '../../src/middleware/security-headers.middleware';

describe('SecurityHeadersMiddleware', () => {
  const originalNodeEnv = process.env.NODE_ENV;

  afterEach(() => {
    process.env.NODE_ENV = originalNodeEnv;
  });

  it('sets hardened headers for every request', () => {
    process.env.NODE_ENV = 'development';
    const middleware = new SecurityHeadersMiddleware();
    const setHeader = jest.fn();
    const next = jest.fn() as NextFunction;

    middleware.use(
      { originalUrl: '/api/email/welcome', path: '/api/email/welcome' } as Request,
      { setHeader } as unknown as Response,
      next,
    );

    expect(setHeader).toHaveBeenCalledWith('X-Content-Type-Options', 'nosniff');
    expect(setHeader).toHaveBeenCalledWith('Cross-Origin-Opener-Policy', 'same-origin');
    expect(setHeader).toHaveBeenCalledWith('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    expect(next).toHaveBeenCalledTimes(1);
  });

  it('adds HSTS only in production', () => {
    process.env.NODE_ENV = 'production';
    const middleware = new SecurityHeadersMiddleware();
    const setHeader = jest.fn();

    middleware.use(
      { originalUrl: '/health', path: '/health' } as Request,
      { setHeader } as unknown as Response,
      jest.fn() as NextFunction,
    );

    expect(setHeader).toHaveBeenCalledWith('Strict-Transport-Security', 'max-age=31536000; includeSubDomains; preload');
  });
});
