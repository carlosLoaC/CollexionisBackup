import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { AchievementModule } from './achievement/achievement.module';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { HealthController } from './health.controller';
import { IndividualModule } from './individual/individual.module';
import { MetricsController } from './metrics.controller';
import { OrganizationModule } from './organization/organization.module';
import { ReputationModule } from './reputation/reputation.module';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      envFilePath: ['.env', '.env.dev'],
      expandVariables: true,
    }),
    ResilientHttpModule.forRoot(),
    IndividualModule,
    OrganizationModule,
    AchievementModule,
    ReputationModule,
  ],
  controllers: [HealthController, MetricsController],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ExtractUserIdMiddleware, CorrelationIdMiddleware).forRoutes('*');
  }
}
