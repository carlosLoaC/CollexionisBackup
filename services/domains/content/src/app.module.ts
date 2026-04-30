import { ExtractUserIdMiddleware, ResilientHttpModule } from '@collexionis/lib/nestjs';
import { MiddlewareConsumer, Module, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { CorrelationIdMiddleware } from './correlation-id.middleware';
import { CurrencyModule } from './currency/currency.module';
import { GeoModule } from './geo/geo.module';
import { HealthController } from './health.controller';
import { CurrencySyncJob } from './jobs/currency-sync.job';
import { GeoSyncJob } from './jobs/geo-sync.job';
import { LanguageSyncJob } from './jobs/language-sync.job';
import { LanguageModule } from './language/language.module';
import { MetricsController } from './metrics.controller';
import { AuditLoggingMiddleware } from './middleware/audit-logging.middleware';
import { RateLimitMiddleware } from './middleware/rate-limit.middleware';
import { SecurityHeadersMiddleware } from './middleware/security-headers.middleware';

const isProduction = process.env.NODE_ENV === 'production';

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      ...(isProduction ? {} : { envFilePath: ['.env.dev'] }),
      expandVariables: true,
    }),
    ResilientHttpModule.forRoot(),
    LanguageModule,
    CurrencyModule,
    GeoModule,
  ],
  controllers: [HealthController, MetricsController],
  providers: [LanguageSyncJob, CurrencySyncJob, GeoSyncJob],
})
export class AppModule implements OnModuleInit, OnModuleDestroy {
  private timerIds: ReturnType<typeof setTimeout | typeof setInterval>[] = [];

  constructor(
    private readonly languageSyncJob: LanguageSyncJob,
    private readonly currencySyncJob: CurrencySyncJob,
    private readonly geoSyncJob: GeoSyncJob,
  ) {}

  onModuleInit() {
    this.scheduleSyncJobs();
  }

  onModuleDestroy() {
    // CRITICAL: Clean up all timers to prevent memory leaks and duplicate job execution
    for (const timerId of this.timerIds) {
      clearTimeout(timerId);
      clearInterval(timerId);
    }
    this.timerIds = [];
  }

  private scheduleSyncJobs() {
    const ONE_HOUR_MS = 60 * 60 * 1000;
    const ONE_DAY_MS = 24 * ONE_HOUR_MS;
    const THIRTY_DAYS_MS = 30 * ONE_DAY_MS;

    // Initial run after 30 seconds
    const initialTimer = setTimeout(() => {
      void this.languageSyncJob.run();
      void this.currencySyncJob.run();
      void this.geoSyncJob.run();
    }, 30_000);
    this.timerIds.push(initialTimer);

    // Daily language sync
    const langTimer = setInterval(() => {
      void this.languageSyncJob.run().catch((err) => {
        console.error('[content] Language sync failed:', err);
      });
    }, ONE_DAY_MS);
    this.timerIds.push(langTimer);

    // Daily currency sync
    const currencyTimer = setInterval(() => {
      void this.currencySyncJob.run().catch((err) => {
        console.error('[content] Currency sync failed:', err);
      });
    }, ONE_DAY_MS);
    this.timerIds.push(currencyTimer);

    // Safe interval for geo sync (30 days)
    const geoTimer = this.scheduleSafeInterval(() => {
      void this.geoSyncJob.run().catch((err) => {
        console.error('[content] Geo sync failed:', err);
      });
    }, THIRTY_DAYS_MS);
    if (geoTimer) {
      this.timerIds.push(geoTimer);
    }
  }

  private scheduleSafeInterval(
    task: () => void,
    intervalMs: number,
  ): ReturnType<typeof setTimeout> | null {
    // MAX_TIMER_MS is JavaScript maximum for setTimeout/setInterval
    const MAX_TIMER_MS = 2_147_483_647;

    if (intervalMs <= MAX_TIMER_MS) {
      return setInterval(task, intervalMs) as any;
    }

    // For very large intervals, use iterative setTimeout (no recursion to prevent stack overflow)
    let targetTime = Date.now() + intervalMs;

    const scheduleNext = () => {
      const now = Date.now();
      const remaining = targetTime - now;
      const nextDelay = Math.min(Math.max(remaining, 0), MAX_TIMER_MS);

      const timerId = setTimeout(() => {
        if (Date.now() >= targetTime) {
          task();
          targetTime = Date.now() + intervalMs;
        }
        // Always schedule next, don't recurse. The new setTimeout replaces the old one.
        scheduleNext();
      }, nextDelay);

      this.timerIds.push(timerId);
    };

    scheduleNext();
    return null;
  }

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
