import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { HealthController } from './health.controller';
import { IndividualModule } from './individual/individual.module';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { OrganizationModule } from './organization/organization.module';
import { PrismaService } from './prisma.service';
import { DeletionPurgeScheduler } from './scheduler/deletion-purge.scheduler';

const isProduction = process.env.NODE_ENV === 'production';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ...(isProduction ? {} : { envFilePath: ['.env.dev'] }),
      expandVariables: true,
    }),
    ResilientHttpModule.forRoot(),
    IndividualModule,
    OrganizationModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [PrismaService, DeletionPurgeScheduler],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    const auditRaw = String(process.env.HTTP_AUDIT_LOG ?? '').trim().toLowerCase();
    const auditEnabled = auditRaw ? auditRaw !== 'false' : process.env.NODE_ENV === 'development';

    const chain = [ExtractUserIdMiddleware, CorrelationIdMiddleware, SecurityHeadersMiddleware, RateLimitMiddleware];
    if (auditEnabled) chain.splice(2, 0, AuditLoggingMiddleware);

    consumer.apply(...chain).forRoutes('*');
  }
}
