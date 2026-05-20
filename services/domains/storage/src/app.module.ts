import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { RateLimitMiddleware } from './rate-limit.middleware';
import { StorageModule } from './storage.module';

const isProduction = process.env.NODE_ENV === 'production';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ...(isProduction ? {} : { envFilePath: ['.env.dev'] }),
      expandVariables: true,
    }),
    ResilientHttpModule.forRoot(),
    StorageModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    // Storage rate-limit is stricter than billing/auth because uploads
    // dominate Render egress + Supabase storage write quota. 60 req/min
    // per actor (or IP fallback) keeps free-tier safe even under burst.
    consumer.apply(ExtractUserIdMiddleware, RateLimitMiddleware).forRoutes('*');
  }
}
