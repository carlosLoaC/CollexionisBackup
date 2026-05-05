import { Body, Controller, Get, Post, Query, UseGuards } from '@nestjs/common';
import { CatalogStatsJob } from '../jobs/catalog-stats.job';
import { InventoryAlignmentJob } from '../jobs/inventory-alignment.job';
import { JobExecutionLockService } from '../jobs/job-execution-lock.service';
import { PioneerGooglePlayJob } from '../jobs/pioneer-google-play.job';
import { PioneerWhatsAppJob } from '../jobs/pioneer-whatsapp.job';
import { SocialEventPublisherJob } from '../jobs/social-event-publisher.job';
import { SocialScoreSummaryJob } from '../jobs/social-score-summary.job';
import { VoteClosureJob } from '../jobs/vote-closure.job';
import { ServiceAuthGuard } from '../security/service-auth.guard';

@Controller('automatics/jobs')
@UseGuards(ServiceAuthGuard)
export class JobsController {
  constructor(
    private readonly voteClosureJob: VoteClosureJob,
    private readonly inventoryAlignmentJob: InventoryAlignmentJob,
    private readonly catalogStatsJob: CatalogStatsJob,
    private readonly socialEventPublisherJob: SocialEventPublisherJob,
    private readonly socialScoreSummaryJob: SocialScoreSummaryJob,
    private readonly pioneerGooglePlayJob: PioneerGooglePlayJob,
    private readonly pioneerWhatsAppJob: PioneerWhatsAppJob,
    private readonly jobExecutionLockService: JobExecutionLockService,
  ) {}

  @Post('vote-closure')
  async runVoteClosure(@Body() body?: {
    expiryMinutes?: number;
    expiryDays?: number;
    systemReviewExpiryMinutes?: number;
    expertReviewExpiryMinutes?: number;
  }) {
    const execution = await this.jobExecutionLockService.runIfAvailable('vote-closure', () =>
      this.voteClosureJob.run(
        body?.expiryMinutes,
        body?.expiryDays,
        body?.systemReviewExpiryMinutes,
        body?.expertReviewExpiryMinutes,
      ),
    );
    if (!execution.executed) {
      return { ok: true, skipped: true, reason: 'vote-closure already running' };
    }
    return { ok: true, ...execution.result };
  }

  @Post('inventory-alignment')
  async runInventoryAlignment() {
    const execution = await this.jobExecutionLockService.runIfAvailable('inventory-alignment', () =>
      this.inventoryAlignmentJob.run(),
    );
    if (!execution.executed) {
      return { ok: true, skipped: true, reason: 'inventory-alignment already running' };
    }
    return { ok: true, ...execution.result };
  }

  @Post('catalog-stats')
  async runCatalogStats() {
    const execution = await this.jobExecutionLockService.runIfAvailable('catalog-stats', () =>
      this.catalogStatsJob.run(),
    );
    if (!execution.executed) {
      return { ok: true, skipped: true, reason: 'catalog-stats already running' };
    }
    return { ok: true, ...execution.result };
  }

  @Post('social-event-publisher')
  async runSocialEventPublisher(@Body() body?: {
    dryRun?: boolean;
    maxEvents?: number;
  }) {
    const execution = await this.jobExecutionLockService.runIfAvailable('social-event-publisher', () =>
      this.socialEventPublisherJob.run({
        dryRun: body?.dryRun,
        maxEvents: body?.maxEvents,
      }),
    );
    if (!execution.executed) {
      return { ok: true, skipped: true, reason: 'social-event-publisher already running' };
    }
    return { ok: true, ...execution.result };
  }

  @Get('social-event-audit')
  async getSocialEventAudit(
    @Query('windowHours') windowHours?: string,
    @Query('maxRows') maxRows?: string,
  ) {
    const parsedHours = Number(windowHours);
    const parsedRows = Number(maxRows);
    const windowMs = Number.isFinite(parsedHours)
      ? Math.max(1, Math.min(parsedHours, 24 * 7)) * 60 * 60 * 1000
      : undefined;
    const boundedRows = Number.isFinite(parsedRows)
      ? Math.max(200, Math.min(parsedRows, 5000))
      : undefined;

    const result = await this.socialEventPublisherJob.getAuditMatrix({
      windowMs,
      maxRows: boundedRows,
    });

    return {
      ok: true,
      ...result,
    };
  }

  @Post('daily')
  async runDaily(@Body() body?: {
    expiryMinutes?: number;
    expiryDays?: number;
    systemReviewExpiryMinutes?: number;
    expertReviewExpiryMinutes?: number;
  }) {
    const voteClosureExecution = await this.jobExecutionLockService.runIfAvailable('vote-closure', () =>
      this.voteClosureJob.run(
        body?.expiryMinutes,
        body?.expiryDays,
        body?.systemReviewExpiryMinutes,
        body?.expertReviewExpiryMinutes,
      ),
    );
    const inventoryAlignmentExecution = await this.jobExecutionLockService.runIfAvailable('inventory-alignment', () =>
      this.inventoryAlignmentJob.run(),
    );
    const catalogStatsExecution = await this.jobExecutionLockService.runIfAvailable('catalog-stats', () =>
      this.catalogStatsJob.run(),
    );
    const socialEventPublisherExecution = await this.jobExecutionLockService.runIfAvailable('social-event-publisher', () =>
      this.socialEventPublisherJob.run(),
    );

    return {
      ok: true,
      voteClosure: voteClosureExecution.executed ? voteClosureExecution.result : { skipped: true },
      inventoryAlignment: inventoryAlignmentExecution.executed ? inventoryAlignmentExecution.result : { skipped: true },
      catalogStats: catalogStatsExecution.executed ? catalogStatsExecution.result : { skipped: true },
      socialEventPublisher: socialEventPublisherExecution.executed ? socialEventPublisherExecution.result : { skipped: true },
    };
  }

  @Post('social-score-summary')
  async runSocialScoreSummary(@Body() body?: { windowMs?: number }) {
    const execution = await this.jobExecutionLockService.runIfAvailable('social-score-summary', () =>
      this.socialScoreSummaryJob.run({
        windowMs: body?.windowMs,
        force: true,
      }),
    );
    if (!execution.executed) {
      return { ok: true, skipped: true, reason: 'social-score-summary already running' };
    }
    return { ok: true, ...execution.result };
  }

  @Post('pioneer-google-play')
  async runPioneerGooglePlay() {
    const execution = await this.jobExecutionLockService.runIfAvailable('pioneer-google-play', () =>
      this.pioneerGooglePlayJob.run(),
    );
    if (!execution.executed) {
      return { ok: true, skipped: true, reason: 'pioneer-google-play already running' };
    }
    return { ok: true, ...execution.result };
  }

  @Post('pioneer-whatsapp')
  async runPioneerWhatsApp() {
    const execution = await this.jobExecutionLockService.runIfAvailable('pioneer-whatsapp', () =>
      this.pioneerWhatsAppJob.run(),
    );
    if (!execution.executed) {
      return { ok: true, skipped: true, reason: 'pioneer-whatsapp already running' };
    }
    return { ok: true, ...execution.result };
  }
}
