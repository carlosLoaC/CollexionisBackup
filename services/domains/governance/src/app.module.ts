import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { ContentReportController } from './content-report.controller';
import { ContentReportService } from './content-report.service';
import { GovernanceSuggestionController } from './governance.controller';
import { GovernanceSuggestionService } from './governance.service';
import { HealthController } from './health.controller';
import { MetricsController } from './metrics.controller';
import { PrismaService } from './prisma.service';
import { PushSenderService } from './push-sender.service';
import { WikiMergeController } from './wiki-merge.controller';
import { WikiMergeService } from './wiki-merge.service';
import { SimilarityStatsController } from './similarity-stats.controller';
import { SimilarityStatsService } from './similarity-stats.service';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
    }),
    ResilientHttpModule.forRoot(),
  ],
  providers: [PrismaService, GovernanceSuggestionService, PushSenderService, ContentReportService, WikiMergeService, SimilarityStatsService],
  controllers: [HealthController, MetricsController, GovernanceSuggestionController, ContentReportController, WikiMergeController, SimilarityStatsController],
})
export class AppModule {
  configure(consumer: MiddlewareConsumer) {
    consumer.apply(ExtractUserIdMiddleware).forRoutes('*');
  }
}
