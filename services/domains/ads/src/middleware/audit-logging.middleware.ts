import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import { NextFunction, Request, Response } from 'express';
import { randomUUID } from 'node:crypto';

type RequestWithMeta = Request & {
  requestId?: string;
  user?: { id?: string; role?: string };
};

@Injectable()
export class AuditLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger(AuditLoggingMiddleware.name);

  use(req: Request, res: Response, next: NextFunction) {
    const startTime = Date.now();
    const requestId = randomUUID();
    const request = req as RequestWithMeta;
    request.requestId = requestId;

    this.logger.log(
      JSON.stringify({
        requestId,
        timestamp: new Date().toISOString(),
        method: req.method,
        path: req.path,
        userId: request.user?.id,
        userRole: request.user?.role,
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
          userId: request.user?.id,
          userRole: request.user?.role,
          type: 'RESPONSE',
        }),
      );
    });

    next();
  }
}
