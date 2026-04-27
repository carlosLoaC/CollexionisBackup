import { AuditLoggingMiddleware } from '../../src/middleware/audit-logging.middleware';

describe('AuditLoggingMiddleware', () => {
  it('attaches request id and logs request/response', () => {
    const middleware = new AuditLoggingMiddleware();
    const loggerSpy = jest.spyOn((middleware as any).logger, 'log').mockImplementation(() => undefined);

    let finishHandler: any = null;
    const req: any = {
      method: 'GET',
      path: '/trading/offers',
      ip: '1.2.3.4',
      headers: { 'user-agent': 'jest' },
      user: { id: 'actor-1', role: 'USER' },
    };
    const res: any = {
      statusCode: 200,
      on: jest.fn((event: string, cb: () => void) => {
        if (event === 'finish') finishHandler = cb;
      }),
    };
    const next = jest.fn();

    middleware.use(req, res, next);
    expect(typeof req.requestId).toBe('string');
    expect(req.requestId.length).toBeGreaterThan(0);
    expect(next).toHaveBeenCalled();

    if (finishHandler) {
      finishHandler();
    }

    expect(loggerSpy).toHaveBeenCalledTimes(2);
    const firstLog = String(loggerSpy.mock.calls[0][0]);
    const secondLog = String(loggerSpy.mock.calls[1][0]);
    expect(firstLog).toContain('"type":"REQUEST"');
    expect(secondLog).toContain('"type":"RESPONSE"');
  });
});
