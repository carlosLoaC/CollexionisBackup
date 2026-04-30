import { ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { SearchAccessService } from './guards/search-access.service';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { PrismaService } from './prisma.service';
import { SearchAccessGuard } from './guards/search-access.guard';
import { SearchController } from './search.controller';
import { SearchService } from './search.service';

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
  controllers: [
    HealthController,
    MetricsController,
    SearchController,
  ],
  providers: [
    PrismaService,
    SearchService,
    SearchAccessService,
    SearchAccessGuard,
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        CorrelationIdMiddleware,
        SecurityHeadersMiddleware,
        AuditLoggingMiddleware,
        RateLimitMiddleware,
      )
      .forRoutes('*');
  }
}
