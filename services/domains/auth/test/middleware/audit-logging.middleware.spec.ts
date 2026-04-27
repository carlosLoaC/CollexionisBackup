import { Logger } from '@nestjs/common';
import { AuditLoggingMiddleware } from '../../src/middleware/audit-logging.middleware';

describe('AuditLoggingMiddleware', () => {
  afterEach(() => {
    delete process.env.HTTP_AUDIT_LOG;
    delete process.env.NODE_ENV;
  });

  it('logs request and response lifecycle with request id', () => {
    process.env.HTTP_AUDIT_LOG = 'true';

    const middleware = new AuditLoggingMiddleware();
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    let finishHandler: (() => void) | undefined;

    const req: any = {
      method: 'POST',
      path: '/api/individual/auth/signin',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
      user: { id: 'u1', role: 'COLLECTOR' },
    };

    const res: any = {
      statusCode: 200,
      on: jest.fn((event: string, handler: () => void) => {
        if (event === 'finish') {
          finishHandler = handler;
        }
      }),
    };

    const next = jest.fn();

    middleware.use(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.requestId).toBeDefined();

    finishHandler?.();
    expect(logSpy).toHaveBeenCalledTimes(2);

    logSpy.mockRestore();
  });

  it('short-circuits when audit logging is disabled', () => {
    process.env.HTTP_AUDIT_LOG = 'false';

    const middleware = new AuditLoggingMiddleware();
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const req: any = { method: 'GET', path: '/health', headers: {}, ip: '127.0.0.1' };
    const res: any = { on: jest.fn(), setHeader: jest.fn() };
    const next = jest.fn();

    middleware.use(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.requestId).toBeUndefined();
    expect(res.on).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
  });

  it('enables audit logging when NODE_ENV is development and HTTP_AUDIT_LOG is undefined', () => {
    delete process.env.HTTP_AUDIT_LOG;
    process.env.NODE_ENV = 'development';

    const middleware = new AuditLoggingMiddleware();
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    let finishHandler: (() => void) | undefined;

    const req: any = {
      method: 'POST',
      path: '/api/test',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
    };

    const res: any = {
      statusCode: 200,
      on: jest.fn((event: string, handler: () => void) => {
        if (event === 'finish') {
          finishHandler = handler;
        }
      }),
    };

    const next = jest.fn();

    middleware.use(req, res, next);
    expect(next).toHaveBeenCalled();
    expect(req.requestId).toBeDefined();
    finishHandler?.();
    expect(logSpy).toHaveBeenCalledTimes(2);

    logSpy.mockRestore();
  });

  it('disables audit logging when NODE_ENV is not development and HTTP_AUDIT_LOG is undefined', () => {
    delete process.env.HTTP_AUDIT_LOG;
    process.env.NODE_ENV = 'production';

    const middleware = new AuditLoggingMiddleware();
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const req: any = { method: 'GET', path: '/api/test', headers: {}, ip: '127.0.0.1' };
    const res: any = { on: jest.fn(), setHeader: jest.fn() };
    const next = jest.fn();

    middleware.use(req, res, next);

    expect(next).toHaveBeenCalled();
    expect(req.requestId).toBeUndefined();
    expect(res.on).not.toHaveBeenCalled();
    expect(logSpy).not.toHaveBeenCalled();

    logSpy.mockRestore();
  });
});
