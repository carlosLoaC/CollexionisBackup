import { Injectable, Logger, NestMiddleware } from '@nestjs/common';
import * as crypto from 'crypto';
import { NextFunction, Request, Response } from 'express';

@Injectable()
export class AuditLoggingMiddleware implements NestMiddleware {
  private readonly logger = new Logger(AuditLoggingMiddleware.name);
  private readonly enabled = (() => {
    const raw = String(process.env.HTTP_AUDIT_LOG ?? '').trim().toLowerCase();
    if (!raw) return process.env.NODE_ENV === 'development';
    return raw !== 'false';
  })();

  use(req: Request, res: Response, next: NextFunction) {
    if (!this.enabled) {
      return next();
    }

    const startTime = Date.now();
    const requestId = crypto.randomUUID();

    // Store request metadata
    (req as any).requestId = requestId;

    const user = (req as any)?.user;

    this.logger.log(JSON.stringify({
      requestId,
      timestamp: new Date().toISOString(),
      method: req.method,
      path: req.path,
      userId: user?.id,
      userRole: user?.role,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
      type: 'REQUEST',
    }));

    res.on('finish', () => {
      const duration = Date.now() - startTime;

      this.logger.log(JSON.stringify({
        requestId,
        timestamp: new Date().toISOString(),
        method: req.method,
        path: req.path,
        statusCode: res.statusCode,
        duration: `${duration}ms`,
        userId: user?.id,
        userRole: user?.role,
        type: 'RESPONSE',
      }));
    });

    next();
  }
}
