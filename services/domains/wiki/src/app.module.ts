import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CollectionController } from './collection/collection.controller';
import { CollectionService } from './collection/collection.service';
import { CollectionTagController } from './collection_tag/collection_tag.controller';
import { CollectionTagService } from './collection_tag/collection_tag.services';
import { CollectionTypeController } from './collection_type/collection_type.controller';
import { CollectionTypeService } from './collection_type/collection_type.services';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { HealthController } from './health.controller';
import { ItemController } from './item/item.controller';
import { ItemService } from './item/item.service';
import { ItemVersionController } from './item_version/item_version.controller';
import { ItemVersionService } from './item_version/item_version.service';
import { MarketPriceAdminController } from './algorithms/market-price-admin.controller';
import { MarketPriceInternalController } from './algorithms/market-price-internal.controller';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { PrismaService } from './prisma.service';
import { PublisherController } from './publisher/publisher.controller';
import { PublisherService } from './publisher/publisher.service';
import { WikiSuggestionsAdminController } from './wiki_suggestions/wiki_suggestions_admin.controller';
import { WikiSuggestionsAdminService } from './wiki_suggestions/wiki_suggestions_admin.service';
import { WikiPublicController } from './wiki_public/wiki_public.controller';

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
    CollectionController,
    PublisherController,
    CollectionTypeController,
    CollectionTagController,
    ItemController,
    ItemVersionController,
    MarketPriceAdminController,
    MarketPriceInternalController,
    WikiSuggestionsAdminController,
    WikiPublicController,
  ],
  providers: [
    PrismaService,
    CollectionService,
    PublisherService,
    CollectionTypeService,
    CollectionTagService,
    ItemService,
    ItemVersionService,
    WikiSuggestionsAdminService,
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
