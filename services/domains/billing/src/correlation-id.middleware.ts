import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  private readonly logger = new Logger('CorrelationIdMiddleware');

  use(req: Request & { correlationId?: string }, res: Response, next: NextFunction) {
    const correlationId = String(req.headers['x-correlation-id'] || '').trim() || randomUUID();

    req.correlationId = correlationId;
    res.setHeader('x-correlation-id', correlationId);

    this.logger.log(
      JSON.stringify({
        correlationId,
        method: req.method,
        path: req.path,
        timestamp: new Date().toISOString(),
        event: 'request_started',
      }),
    );

    const originalSend = res.send;
    const logger = this.logger;
    res.send = function (data) {
      logger.log(
        JSON.stringify({
          correlationId,
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          timestamp: new Date().toISOString(),
          event: 'request_completed',
        }),
      );
      return originalSend.call(this, data);
    };

    next();
  }
}
