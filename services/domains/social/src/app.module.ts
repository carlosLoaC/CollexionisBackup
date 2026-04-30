import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ChatModule } from './chat/chat.module';
import { ClansModule } from './clans/clans.module';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { FeedModule } from './feed/feed.module';
import { FriendsModule } from './friends/friends.module';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { PostModule } from './post/post.module';
import { PrismaService } from './prisma.service';
import { RateLimiterService } from './rate-limiter.service';

const isProduction = process.env.NODE_ENV === 'production';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ...(isProduction ? {} : { envFilePath: ['.env.dev'] }),
      expandVariables: true,
    }),
    ResilientHttpModule.forRoot(),
    ChatModule,
    ClansModule,
    FriendsModule,
    FeedModule,
    PostModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [PrismaService, RateLimiterService],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        ExtractUserIdMiddleware,
        CorrelationIdMiddleware,
        SecurityHeadersMiddleware,
        AuditLoggingMiddleware,
        RateLimitMiddleware,
      )
      .forRoutes('*');
  }
}
