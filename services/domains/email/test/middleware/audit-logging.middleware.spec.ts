import { NextFunction, Request, Response } from 'express';
import { AuditLoggingMiddleware } from '../../src/middleware/audit-logging.middleware';

describe('AuditLoggingMiddleware', () => {
  it('logs request and response lifecycle', () => {
    const middleware = new AuditLoggingMiddleware();
    const loggerSpy = jest.spyOn(middleware['logger'], 'log').mockImplementation(() => undefined);
    const finishCallbacks: Array<() => void> = [];

    const req = {
      method: 'POST',
      path: '/api/email/welcome',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest-agent' },
    } as unknown as Request;

    const res = {
      statusCode: 200,
      on: jest.fn((event: string, cb: () => void) => {
        if (event === 'finish') finishCallbacks.push(cb);
      }),
    } as unknown as Response;

    const next = jest.fn() as NextFunction;
    middleware.use(req, res, next);
    finishCallbacks.forEach((cb) => cb());

    expect(next).toHaveBeenCalledTimes(1);
    expect(loggerSpy).toHaveBeenCalledTimes(2);
  });
});
