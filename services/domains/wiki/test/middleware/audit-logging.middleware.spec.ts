import { Logger } from '@nestjs/common';
import { AuditLoggingMiddleware } from '../../src/middleware/audit-logging.middleware';

describe('AuditLoggingMiddleware', () => {
  it('logs request and response metadata with requestId', () => {
    const middleware = new AuditLoggingMiddleware();
    const next = jest.fn();

    const loggerSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const uuidSpy = jest.spyOn(require('crypto'), 'randomUUID').mockReturnValue('req-123');

    let finishHandler: (() => void) | undefined;
    const req = {
      method: 'GET',
      path: '/health',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
      user: { id: 'u1', role: 'SYSTEM' },
    } as any;

    const res = {
      statusCode: 200,
      on: jest.fn((event: string, cb: () => void) => {
        if (event === 'finish') finishHandler = cb;
      }),
    } as any;

    middleware.use(req, res, next);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.requestId).toBe('req-123');

    finishHandler?.();

    expect(loggerSpy).toHaveBeenCalledTimes(2);
    const firstCallPayload = loggerSpy.mock.calls[0][0] as string;
    const secondCallPayload = loggerSpy.mock.calls[1][0] as string;

    expect(firstCallPayload).toContain('"type":"REQUEST"');
    expect(secondCallPayload).toContain('"type":"RESPONSE"');

    uuidSpy.mockRestore();
    loggerSpy.mockRestore();
  });
});
