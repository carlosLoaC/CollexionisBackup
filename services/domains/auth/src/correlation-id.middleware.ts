import { Injectable, NestMiddleware } from '@nestjs/common';
import * as crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

/**
 * Middleware para agregar Correlation ID a cada request
 * Útil para tracing distribuido
 */
@Injectable()
export class CorrelationIdMiddleware implements NestMiddleware {
  use(req: Request & { correlationId?: string }, res: Response, next: NextFunction) {
    const correlationId =
      (req.headers['x-correlation-id'] as string) ||
      (typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`);

    // Agregar al request
    req.correlationId = correlationId;

    // Agregar al response header
    res.setHeader('x-correlation-id', correlationId);

    next();
  }
}
