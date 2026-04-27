import { Logger } from '@nestjs/common';
import { StructuredLogger, createLogEntry } from './structured-logger';

describe('StructuredLogger', () => {
  it('logs structured payloads for log/error/debug', () => {
    const logSpy = jest.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    const errorSpy = jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined);
    const debugSpy = jest.spyOn(Logger.prototype, 'debug').mockImplementation(() => undefined);

    const logger = new StructuredLogger();
    logger.log({ action: 'a', status: 'initiated', timestamp: new Date().toISOString() });
    logger.error({ action: 'a', status: 'error', timestamp: new Date().toISOString(), error: 'boom' });
    logger.debug({ action: 'a', status: 'completed', timestamp: new Date().toISOString() });

    expect(logSpy).toHaveBeenCalledTimes(1);
    expect(errorSpy).toHaveBeenCalledTimes(1);
    expect(debugSpy).toHaveBeenCalledTimes(1);

    logSpy.mockRestore();
    errorSpy.mockRestore();
    debugSpy.mockRestore();
  });

  it('creates merged log entries with defaults and overrides', () => {
    const entry = createLogEntry('post_create', 'completed', 'actor-1', {
      correlationId: 'corr-1',
      resource: 'post',
      resourceId: 'p1',
      details: { x: 1 },
    });

    expect(entry).toEqual(
      expect.objectContaining({
        action: 'post_create',
        status: 'completed',
        actorId: 'actor-1',
        correlationId: 'corr-1',
        resource: 'post',
        resourceId: 'p1',
        details: { x: 1 },
      }),
    );
    expect(typeof entry.timestamp).toBe('string');
  });
});
