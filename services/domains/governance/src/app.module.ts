import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GovernanceSuggestionController } from './governance.controller';
import { GovernanceSuggestionService } from './governance.service';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { PrismaService } from './prisma.service';
import { PushSenderService } from './push-sender.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ResilientHttpModule.forRoot(),
  ],
  providers: [PrismaService, GovernanceSuggestionService, PushSenderService],
  controllers: [HealthController, MetricsController, GovernanceSuggestionController],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ExtractUserIdMiddleware).forRoutes('*');
  }
}
