import { Logger } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { CorrelationIdMiddleware } from '../correlation-id.middleware';
import { AuditLoggingMiddleware } from './audit-logging.middleware';
import { SecurityHeadersMiddleware } from './security-headers.middleware';

describe('Middleware stack (automatics)', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    process.env.NODE_ENV = 'test';
  });

  it('applies security headers and adds hsts in production', () => {
    process.env.NODE_ENV = 'production';
    const middleware = new SecurityHeadersMiddleware();
    const res = { setHeader: jest.fn() } as unknown as Response;

    middleware.use({} as Request, res, jest.fn() as unknown as NextFunction);

    expect(res.setHeader).toHaveBeenCalledWith('X-Frame-Options', 'DENY');
    expect(res.setHeader).toHaveBeenCalledWith('Strict-Transport-Security', expect.any(String));
  });

  it('sets and propagates correlation id through response send hook', () => {
    const middleware = new CorrelationIdMiddleware();
    const req: any = { headers: {}, method: 'GET', path: '/health' };
    const res: any = {
      setHeader: jest.fn(),
      send: jest.fn().mockReturnThis(),
      statusCode: 200,
    };
    const next = jest.fn();

    middleware.use(req, res, next);

    expect(typeof req.correlationId).toBe('string');
    expect(req.correlationId.length).toBeGreaterThan(0);
    expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', req.correlationId);
    res.send({ ok: true });
    expect(next).toHaveBeenCalled();
  });

  it('writes audit request and response logs', () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const middleware = new AuditLoggingMiddleware();

    let finishCb: (() => void) | undefined;
    const req = {
      method: 'POST',
      path: '/automatics/jobs',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
      user: { id: 'u1', role: 'admin' },
    } as any;
    const res = {
      statusCode: 201,
      on: jest.fn((event: string, cb: () => void) => {
        if (event === 'finish') finishCb = cb;
      }),
    } as any;

    middleware.use(req, res, jest.fn());
    expect(typeof req.requestId).toBe('string');
    expect(req.requestId.length).toBeGreaterThan(0);
    expect(typeof finishCb).toBe('function');

    finishCb?.();
    expect(logSpy).toHaveBeenCalledTimes(2);

    logSpy.mockRestore();
  });
});
