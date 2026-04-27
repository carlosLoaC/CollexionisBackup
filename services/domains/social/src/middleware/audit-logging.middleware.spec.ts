import { Logger } from '@nestjs/common';
import { AuditLoggingMiddleware } from './audit-logging.middleware';

describe('AuditLoggingMiddleware', () => {
  it('logs request and response lifecycle', () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const middleware = new AuditLoggingMiddleware();

    let finishCb: (() => void) | undefined;
    const req = {
      method: 'POST',
      path: '/social/feed',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
      user: { id: 'u1', role: 'member' },
    } as any;
    const res = {
      statusCode: 201,
      on: jest.fn((event: string, cb: () => void) => {
        if (event === 'finish') finishCb = cb;
      }),
    } as any;

    middleware.use(req, res, jest.fn());

    expect(typeof req.requestId).toBe('string');
    expect(typeof finishCb).toBe('function');

    finishCb?.();
    expect(logSpy).toHaveBeenCalledTimes(2);

    logSpy.mockRestore();
  });
});
