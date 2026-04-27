import { Logger } from '@nestjs/common';
import { v4 as uuidv4 } from 'uuid';
import { CorrelationIdMiddleware } from '../../src/correlation-id.middleware';

jest.mock('uuid', () => ({
  v4: jest.fn(),
}));

describe('CorrelationIdMiddleware', () => {
  beforeEach(() => {
    (uuidv4 as jest.Mock).mockReturnValue('generated-correlation-id');
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('uses inbound correlation id header and logs start/completion', () => {
    const middleware = new CorrelationIdMiddleware();
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);

    const req: any = {
      headers: { 'x-correlation-id': 'cid-123' },
      method: 'GET',
      path: '/api/items',
    };

    const res: any = {
      statusCode: 200,
      setHeader: jest.fn(),
      send: jest.fn(function send(data: unknown) {
        return data;
      }),
    };

    const next = jest.fn();

    middleware.use(req, res, next);
    expect(req.correlationId).toBe('cid-123');
    expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', 'cid-123');
    expect(next).toHaveBeenCalled();

    res.send({ ok: true });
    expect(logSpy).toHaveBeenCalledTimes(2);
  });

  it('generates correlation id when header is missing', () => {
    const middleware = new CorrelationIdMiddleware();
    const req: any = { headers: {}, method: 'POST', path: '/api/items' };
    const res: any = {
      statusCode: 201,
      setHeader: jest.fn(),
      send: jest.fn(function send(data: unknown) {
        return data;
      }),
    };

    middleware.use(req, res, jest.fn());

    expect(req.correlationId).toBe('generated-correlation-id');
    expect(res.setHeader).toHaveBeenCalledWith('x-correlation-id', 'generated-correlation-id');
  });
});
