import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CatalogStatsService } from './catalog-stats.service';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { PrismaService } from './prisma.service';
import { UserCollectionController } from './user_collection/user_collection.controller';
import { UserCollectionService } from './user_collection/user_collection.service';
import { UserItemController } from './user_item/user_item.controller';
import { UserItemService } from './user_item/user_item.service';
import { UserItemVersionController } from './user_item_version/user_item_version.controller';
import { UserItemVersionService } from './user_item_version/user_item_version.service';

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
    UserCollectionController,
    UserItemController,
    UserItemVersionController,
  ],
  providers: [
    PrismaService,
    CatalogStatsService,
    UserCollectionService,
    UserItemService,
    UserItemVersionService,
  ],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        ExtractUserIdMiddleware,  // FIRST: Extract canonical actorId from JWT/header
        CorrelationIdMiddleware,
        SecurityHeadersMiddleware,
        AuditLoggingMiddleware,
        RateLimitMiddleware,
      )
      .forRoutes('*');
  }
}
