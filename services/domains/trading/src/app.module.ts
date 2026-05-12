import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { GiftsModule } from './gifts/gifts.module';
import { HealthController } from './health.controller';
import { MatchModule } from './match/match.module';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { OffersModule } from './offers/offers.module';
import { PrismaService } from './prisma.service';
import { QrTransferModule } from './qr-transfer/qr-transfer.module';
import { TransactionsModule } from './transactions/transactions.module';
import { WishlistModule } from './wishlist/wishlist.module';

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
    MatchModule,
    GiftsModule,
    OffersModule,
    QrTransferModule,
    TransactionsModule,
    WishlistModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [PrismaService],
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
