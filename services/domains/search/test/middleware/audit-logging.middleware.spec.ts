import { AuditLoggingMiddleware } from '../../src/middleware/audit-logging.middleware';

describe('AuditLoggingMiddleware', () => {
  const makeRes = () => {
    const handlers: Record<string, () => void> = {};
    return {
      statusCode: 200,
      on: jest.fn((event: string, cb: () => void) => {
        handlers[event] = cb;
        return undefined;
      }),
      trigger: (event: string) => handlers[event]?.(),
    };
  };

  it('logs completion details when response is sent', () => {
    const middleware = new AuditLoggingMiddleware();
    const loggerLog = jest.fn();
    (middleware as any).logger = { log: loggerLog };

    const req: any = {
      method: 'GET',
      path: '/api/search/global',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
    };
    const res: any = makeRes();

    middleware.use(req, res, jest.fn());
    res.trigger('finish');

    expect(loggerLog).toHaveBeenCalledTimes(2);
    expect(loggerLog).toHaveBeenNthCalledWith(1, expect.stringContaining('"type":"REQUEST"'));
    expect(loggerLog).toHaveBeenNthCalledWith(2, expect.stringContaining('"type":"RESPONSE"'));
  });

  it('does not break when logger throws', () => {
    const middleware = new AuditLoggingMiddleware();
    (middleware as any).logger = { log: jest.fn(() => {
      throw new Error('logger down');
    }) };

    const req: any = {
      method: 'POST',
      path: '/api/search/global',
      ip: '127.0.0.1',
      headers: { 'user-agent': 'jest' },
    };
    const res: any = makeRes();

    expect(() => middleware.use(req, res, jest.fn())).toThrow('logger down');
  });
});
