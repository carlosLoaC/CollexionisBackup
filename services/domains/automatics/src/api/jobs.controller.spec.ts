import { JobsController } from './jobs.controller';

describe('JobsController', () => {
  const makeController = () => {
    const voteClosureJob = { run: jest.fn() };
    const inventoryAlignmentJob = { run: jest.fn() };
    const catalogStatsJob = { run: jest.fn() };
    const socialEventPublisherJob = { run: jest.fn() };
    const socialScoreSummaryJob = { run: jest.fn() };
    const pioneerGooglePlayJob = { run: jest.fn() };
    const pioneerWhatsAppJob = { run: jest.fn() };
    const jobExecutionLockService = { runIfAvailable: jest.fn() };

    const controller = new JobsController(
      voteClosureJob as any,
      inventoryAlignmentJob as any,
      catalogStatsJob as any,
      socialEventPublisherJob as any,
      socialScoreSummaryJob as any,
      pioneerGooglePlayJob as any,
      pioneerWhatsAppJob as any,
      jobExecutionLockService as any,
    );

    return {
      controller,
      voteClosureJob,
      inventoryAlignmentJob,
      catalogStatsJob,
      socialEventPublisherJob,
      socialScoreSummaryJob,
      pioneerGooglePlayJob,
      pioneerWhatsAppJob,
      jobExecutionLockService,
    };
  };

  beforeEach(() => jest.clearAllMocks());

  it('runs individual jobs and returns result when lock executes', async () => {
    const ctx = makeController();
    ctx.jobExecutionLockService.runIfAvailable.mockImplementation(async (_name: string, fn: () => Promise<unknown>) => ({
      executed: true,
      result: await fn(),
    }));

    ctx.voteClosureJob.run.mockResolvedValueOnce({ closed: 2 });
    ctx.inventoryAlignmentJob.run.mockResolvedValueOnce({ aligned: 3 });
    ctx.catalogStatsJob.run.mockResolvedValueOnce({ updated: 5 });
    ctx.socialEventPublisherJob.run.mockResolvedValueOnce({ published: 7 });
    ctx.socialScoreSummaryJob.run.mockResolvedValueOnce({ summaries: 4 });

    await expect(ctx.controller.runVoteClosure({ expiryMinutes: 10 })).resolves.toEqual({ ok: true, closed: 2 });
    await expect(ctx.controller.runInventoryAlignment()).resolves.toEqual({ ok: true, aligned: 3 });
    await expect(ctx.controller.runCatalogStats()).resolves.toEqual({ ok: true, updated: 5 });
    await expect(ctx.controller.runSocialEventPublisher({ dryRun: true, maxEvents: 12 })).resolves.toEqual({ ok: true, published: 7 });
    await expect(ctx.controller.runSocialScoreSummary({ windowMs: 10_000 })).resolves.toEqual({ ok: true, summaries: 4 });
  });

  it('returns skipped payload when lock is already held', async () => {
    const ctx = makeController();
    ctx.jobExecutionLockService.runIfAvailable.mockResolvedValue({ executed: false });

    await expect(ctx.controller.runVoteClosure()).resolves.toEqual(
      expect.objectContaining({ ok: true, skipped: true, reason: 'vote-closure already running' }),
    );
    await expect(ctx.controller.runInventoryAlignment()).resolves.toEqual(
      expect.objectContaining({ ok: true, skipped: true, reason: 'inventory-alignment already running' }),
    );
    await expect(ctx.controller.runCatalogStats()).resolves.toEqual(
      expect.objectContaining({ ok: true, skipped: true, reason: 'catalog-stats already running' }),
    );
    await expect(ctx.controller.runSocialEventPublisher()).resolves.toEqual(
      expect.objectContaining({ ok: true, skipped: true, reason: 'social-event-publisher already running' }),
    );
    await expect(ctx.controller.runSocialScoreSummary()).resolves.toEqual(
      expect.objectContaining({ ok: true, skipped: true, reason: 'social-score-summary already running' }),
    );
  });

  it('runs daily pipeline with mixed executed/skipped states', async () => {
    const ctx = makeController();
    const responses = [
      { executed: true, result: { closed: 1 } },
      { executed: false },
      { executed: true, result: { updated: 2 } },
      { executed: false },
    ];
    ctx.jobExecutionLockService.runIfAvailable.mockImplementation(async () => responses.shift());

    await expect(ctx.controller.runDaily({ expiryDays: 1 })).resolves.toEqual({
      ok: true,
      voteClosure: { closed: 1 },
      inventoryAlignment: { skipped: true },
      catalogStats: { updated: 2 },
      socialEventPublisher: { skipped: true },
    });
  });
});
