import { Logger } from '@nestjs/common';
import { CorrelationIdMiddleware } from '../src/correlation-id.middleware';

describe('CorrelationIdMiddleware', () => {
  let middleware: CorrelationIdMiddleware;

  beforeEach(() => {
    middleware = new CorrelationIdMiddleware();
  });

  it('uses incoming correlation id and logs request lifecycle', () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const send = jest.fn().mockReturnValue('sent');
    const request = {
      headers: { 'x-correlation-id': 'cid-123' },
      method: 'GET',
      path: '/health',
    };
    const response = {
      statusCode: 200,
      setHeader: jest.fn(),
      send,
    };
    const next = jest.fn();

    middleware.use(request as never, response as never, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect((request as { correlationId?: string }).correlationId).toBe('cid-123');
    expect(response.setHeader).toHaveBeenCalledWith('x-correlation-id', 'cid-123');

    response.send('ok');
    expect(logSpy).toHaveBeenCalledTimes(2);
    logSpy.mockRestore();
  });

  it('generates correlation id when header is absent', () => {
    const request = {
      headers: {},
      method: 'POST',
      path: '/api/test',
    };
    const response = {
      statusCode: 201,
      setHeader: jest.fn(),
      send: jest.fn().mockReturnValue('sent'),
    };

    middleware.use(request as never, response as never, jest.fn());

    const cid = (request as { correlationId?: string }).correlationId;
    expect(typeof cid).toBe('string');
    expect((cid || '').length).toBeGreaterThan(10);
    expect(response.setHeader).toHaveBeenCalledWith('x-correlation-id', cid);
  });
});
