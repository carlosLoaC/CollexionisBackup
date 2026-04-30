import { Logger, MiddlewareConsumer, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { IdempotencyMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { AdministrationController } from './administration/administration.controller';
import { AdministrationService } from './administration/administration.service';
import { JobsController } from './api/jobs.controller';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { HealthController } from './health.controller';
import { CatalogStatsJob } from './jobs/catalog-stats.job';
import { InventoryAlignmentJob } from './jobs/inventory-alignment.job';
import { JobExecutionLockService } from './jobs/job-execution-lock.service';
import { PioneerGooglePlayJob } from './jobs/pioneer-google-play.job';
import { PioneerWhatsAppJob } from './jobs/pioneer-whatsapp.job';
import { SocialEventPublisherJob } from './jobs/social-event-publisher.job';
import { SocialScoreSummaryJob } from './jobs/social-score-summary.job';
import { VoteClosureJob } from './jobs/vote-closure.job';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';
import { PrismaService } from './prisma.service';
import { ServiceAuthGuard } from './security/service-auth.guard';

const isProduction = process.env.NODE_ENV === 'production';
const DEFAULT_GOVERNANCE_CYCLE_INTERVAL_MINUTES = 7;
const DEFAULT_STARTUP_DELAY_MS = 60_000;

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ...(isProduction ? {} : { envFilePath: ['.env.dev'] }),
      expandVariables: true,
    }),
    ResilientHttpModule.forRoot(),
  ],
  controllers: [
    HealthController,
    MetricsController,
    JobsController,
    AdministrationController,
  ],
  providers: [
    ServiceAuthGuard,
    PrismaService,
    AdministrationService,
    JobExecutionLockService,
    VoteClosureJob,
    InventoryAlignmentJob,
    CatalogStatsJob,
    SocialEventPublisherJob,
    SocialScoreSummaryJob,
    PioneerGooglePlayJob,
    PioneerWhatsAppJob,
  ],
})
export class AppModule implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(AppModule.name);
  private schedulerHandle: NodeJS.Timeout | null = null;

  constructor(
    private readonly voteClosureJob: VoteClosureJob,
    private readonly inventoryAlignmentJob: InventoryAlignmentJob,
    private readonly catalogStatsJob: CatalogStatsJob,
    private readonly socialEventPublisherJob: SocialEventPublisherJob,
    private readonly socialScoreSummaryJob: SocialScoreSummaryJob,
    private readonly pioneerGooglePlayJob: PioneerGooglePlayJob,
    private readonly pioneerWhatsAppJob: PioneerWhatsAppJob,
    private readonly prisma: PrismaService,
    private readonly jobExecutionLockService: JobExecutionLockService,
  ) {}

  onModuleInit() {
    this.scheduleDynamicGovernanceCycle(DEFAULT_STARTUP_DELAY_MS);
  }

  onModuleDestroy() {
    if (this.schedulerHandle) {
      clearTimeout(this.schedulerHandle);
      this.schedulerHandle = null;
    }
  }

  /**
   * Schedules governance jobs with a dynamic interval loaded from SystemSetting.
   * The interval is re-read before every cycle, so runtime changes apply without restart.
   */
  private scheduleDynamicGovernanceCycle(delayMs: number) {
    if (this.schedulerHandle) {
      clearTimeout(this.schedulerHandle);
      this.schedulerHandle = null;
    }

    this.schedulerHandle = setTimeout(() => {
      void this.runGovernanceCycleAndReschedule();
    }, Math.max(1_000, Math.floor(delayMs)));
  }

  private async runGovernanceCycleAndReschedule() {
    await this.executeScheduledJob('vote-closure', () => this.voteClosureJob.run());
    await this.executeScheduledJob('inventory-alignment', () => this.inventoryAlignmentJob.run());
    await this.executeScheduledJob('catalog-stats', () => this.catalogStatsJob.run());
    await this.executeScheduledJob('social-event-publisher', () => this.socialEventPublisherJob.run());
    await this.executeScheduledJob('social-score-summary', () => this.socialScoreSummaryJob.run());
    await this.executeScheduledJob('pioneer-google-play', () => this.pioneerGooglePlayJob.run());
    await this.executeScheduledJob('pioneer-whatsapp', () => this.pioneerWhatsAppJob.run());

    const nextDelay = await this.getGovernanceCycleDelayMs();
    this.scheduleDynamicGovernanceCycle(nextDelay);
  }

  private async getGovernanceCycleDelayMs(): Promise<number> {
    try {
      const row = await this.prisma.systemSetting.findUnique({
        where: { key: 'automatics.jobs.governance_cycle.interval_minutes' },
        select: { value: true },
      });

      const parsedMinutes = Number(row?.value ?? DEFAULT_GOVERNANCE_CYCLE_INTERVAL_MINUTES);
      const minutes = Number.isFinite(parsedMinutes) && parsedMinutes > 0
        ? parsedMinutes
        : DEFAULT_GOVERNANCE_CYCLE_INTERVAL_MINUTES;
      return Math.max(1, Math.floor(minutes)) * 60_000;
    } catch {
      return DEFAULT_GOVERNANCE_CYCLE_INTERVAL_MINUTES * 60_000;
    }
  }

  private async executeScheduledJob(jobKey: string, runner: () => Promise<unknown>): Promise<void> {
    try {
      const execution = await this.jobExecutionLockService.runIfAvailable(jobKey, runner);
      if (!execution.executed) {
        this.logger.warn(`${jobKey} already running, skipping scheduled execution`);
      }
    } catch (err) {
      this.logger.error(`${jobKey} failed`, err as any);
    }
  }

  configure(consumer: MiddlewareConsumer) {
    consumer
      .apply(
        IdempotencyMiddleware,
        CorrelationIdMiddleware,
        SecurityHeadersMiddleware,
        AuditLoggingMiddleware,
        RateLimitMiddleware,
      )
      .forRoutes('*');
  }
}

