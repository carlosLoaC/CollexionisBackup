import { ResilientHttpModule } from '@collexionis/lib/nestjs';
/**
 * EMAIL MODULE
 * Módulo NestJS exportable para usar en cualquier servicio
 */

import { MiddlewareConsumer, Module, NestModule, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_PIPE } from '@nestjs/core';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { EmailController } from './email.controller';
import { EmailInternalAuthService } from './email-internal-auth.service';
import { EmailService } from './email.service';
import { EmailInternalAuthGuard } from './guards/email-internal-auth.guard';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { MetricsService } from './metrics.service';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';

const isProduction = process.env.NODE_ENV === 'production';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      // In production (Render), read only from provider env vars (process.env).
      // In dev, load only the service-local .env.dev.
      ...(isProduction ? {} : { envFilePath: ['.env.dev'] }),
      expandVariables: true,
    }),
    ResilientHttpModule.forRoot(),
  ],
  providers: [
    EmailService,
    MetricsService,
    EmailInternalAuthService,
    EmailInternalAuthGuard,
    {
      provide: APP_PIPE,
      useFactory: () =>
        new ValidationPipe({
          whitelist: true,
          transform: true,
          forbidNonWhitelisted: true,
          transformOptions: { enableImplicitConversion: true },
        }),
    },
  ],
  controllers: [EmailController, HealthController, MetricsController],
  exports: [EmailService, MetricsService],
})
export class EmailModule implements NestModule {
  configure(consumer: MiddlewareConsumer) {
    const auditRaw = String(process.env.HTTP_AUDIT_LOG ?? '').trim().toLowerCase();
    const auditEnabled = auditRaw ? auditRaw !== 'false' : process.env.NODE_ENV === 'development';

    const chain = [CorrelationIdMiddleware, SecurityHeadersMiddleware, RateLimitMiddleware];
    if (auditEnabled) chain.splice(2, 0, AuditLoggingMiddleware);

    consumer.apply(...chain).forRoutes('*');
  }
}
