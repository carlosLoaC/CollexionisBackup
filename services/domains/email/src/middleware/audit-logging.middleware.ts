import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import * as crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

type RequestWithRequestId = Request & { requestId?: string };

@Injectable()
export class AuditLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger(AuditLoggingMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    const startTime = Date.now();
    const requestId = crypto.randomUUID();

    (req as RequestWithRequestId).requestId = requestId;

    this.logger.log(
      JSON.stringify({
        requestId,
        timestamp: new Date().toISOString(),
        method: req.method,
        path: req.path,
        ip: req.ip,
        userAgent: req.headers['user-agent'],
        type: 'REQUEST',
      }),
    );

    res.on('finish', () => {
      const duration = Date.now() - startTime;
      this.logger.log(
        JSON.stringify({
          requestId,
          timestamp: new Date().toISOString(),
          method: req.method,
          path: req.path,
          statusCode: res.statusCode,
          duration: `${duration}ms`,
          type: 'RESPONSE',
        }),
      );
    });

    next();
  }
}
