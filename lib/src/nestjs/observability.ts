import { randomUUID } from 'node:crypto';
import type { INestApplication, LoggerService, NestInterceptor } from '@nestjs/common';
import { Injectable } from '@nestjs/common';
import type { CallHandler, ExecutionContext } from '@nestjs/common';
import * as Sentry from '@sentry/node';
import { catchError } from 'rxjs/operators';
import { throwError } from 'rxjs';

const CORRELATION_ID_HEADER = 'x-correlation-id';
const ACTOR_ID_HEADER = 'x-actor-id';

@Injectable()
class SentryExceptionInterceptor implements NestInterceptor {
  constructor(private readonly serviceName: string) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const isHttp = context.getType() === 'http';
    if (!isHttp) {
      return next.handle();
    }

    const request = context.switchToHttp().getRequest();
    const method = String(request?.method ?? 'UNKNOWN');
    const url = String(request?.originalUrl ?? request?.url ?? 'UNKNOWN');
    const actorId = String(request?.headers?.[ACTOR_ID_HEADER] ?? 'anonymous');
    const correlationId = String(request?.headers?.[CORRELATION_ID_HEADER] ?? 'unknown');

    return next.handle().pipe(
      catchError((error: unknown) => {
        const maybeHttpError = error as { getStatus?: () => number };
        const status = typeof maybeHttpError.getStatus === 'function' ? Number(maybeHttpError.getStatus()) : 500;

        // Keep 4xx as signal noise control; capture server-side failures.
        if (status >= 500) {
          Sentry.withScope((scope) => {
            scope.setTag('service', this.serviceName);
            scope.setTag('http.method', method);
            scope.setTag('http.url', url);
            scope.setTag('actor.id', actorId);
            scope.setTag('correlation.id', correlationId);
            scope.setLevel('error');
            scope.setExtra('status', status);
            Sentry.captureException(error instanceof Error ? error : new Error(String(error)));
          });
        }

        return throwError(() => error);
      }),
    );
  }
}

export function enableServiceObservability(
  app: INestApplication,
  serviceName: string,
  logger?: LoggerService,
): void {
  app.use((req: any, res: any, next: () => void) => {
    const fromHeader = String(req?.headers?.[CORRELATION_ID_HEADER] ?? '').trim();
    const correlationId = fromHeader || randomUUID();

    req.headers[CORRELATION_ID_HEADER] = correlationId;
    res.setHeader(CORRELATION_ID_HEADER, correlationId);

    next();
  });

  app.useGlobalInterceptors(new SentryExceptionInterceptor(serviceName));
  logger?.log?.(`Observability enabled for ${serviceName}`);
}
