import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';

/**
 * Middleware para agregar Correlation ID a cada request
 * Útil para tracing distribuido
 */
@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  private logger = new Logger('CorrelationIdMiddleware');

  use(req: Request & { correlationId?: string }, res: Response, next: NextFunction) {
    const correlationId =
      (req.headers['x-correlation-id'] as string) || uuidv4();

    // Agregar al request
    req.correlationId = correlationId;

    // Agregar al response header
    res.setHeader('x-correlation-id', correlationId);

    // Log inicial
    this.logger.log(
      JSON.stringify({
        correlationId,
        method: req.method,
        path: req.path,
        timestamp: new Date().toISOString(),
        event: 'request_started',
      }),
    );

    // Hook al terminar la respuesta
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
