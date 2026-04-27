import { SocialScoreSummaryJob } from '../../src/jobs/social-score-summary.job';

describe('SocialScoreSummaryJob', () => {
  const makePrisma = (rows: object[] = []) => ({
    systemPost: {
      findMany: jest.fn().mockResolvedValue(rows),
    },
  });

  const makeRow = (
    bucket: string,
    templateKey: string,
    rankingSeedScore: number,
    targetActorId: string | null = null,
  ) => ({
    templateKey,
    templateData: { distributionBucket: bucket, rankingSeedScore },
    targetActorId,
  });

  it('returns empty summary when no SystemPosts exist', async () => {
    const prisma = makePrisma([]);
    const job = new SocialScoreSummaryJob(prisma as any);

    const result = await job.run({ force: true });

    expect(result).not.toBeNull();
    expect(result!.totalSocialPosts).toBe(0);
    expect(result!.avgScoreOverall).toBe(0);
    expect(result!.countByBucket).toEqual({});
    expect(result!.countByTemplateKey).toEqual({});
  });

  it('aggregates countByBucket, countByTemplateKey and avgScoreByBucket correctly', async () => {
    const prisma = makePrisma([
      makeRow('relevance', 'governance.wiki_entity_approved', 0.8),
      makeRow('relevance', 'governance.wiki_entity_approved', 0.6),
      makeRow('adjacent', 'trading.transaction_completed', 0.4),
      makeRow('exploration', 'governance.wiki_entity_approved', 0.2),
    ]);
    const job = new SocialScoreSummaryJob(prisma as any);

    const result = await job.run({ force: true });

    expect(result!.totalSocialPosts).toBe(4);
    expect(result!.countByBucket).toEqual({ relevance: 2, adjacent: 1, exploration: 1 });
    expect(result!.countByTemplateKey).toEqual({
      'governance.wiki_entity_approved': 3,
      'trading.transaction_completed': 1,
    });
    expect(result!.avgScoreByBucket['relevance']).toBeCloseTo(0.7, 4);
    expect(result!.avgScoreByBucket['adjacent']).toBeCloseTo(0.4, 4);
    expect(result!.avgScoreByBucket['exploration']).toBeCloseTo(0.2, 4);
    expect(result!.avgScoreOverall).toBeCloseTo(0.5, 4);
  });

  it('separates targeted vs global posts', async () => {
    const prisma = makePrisma([
      makeRow('relevance', 'evt.a', 0.9, 'actor-1'),
      makeRow('relevance', 'evt.a', 0.9, 'actor-2'),
      makeRow('adjacent', 'evt.b', 0.5, null),
    ]);
    const job = new SocialScoreSummaryJob(prisma as any);

    const result = await job.run({ force: true });

    expect(result!.targetedPostsCount).toBe(2);
    expect(result!.globalPostsCount).toBe(1);
  });

  it('skips rows without distributionBucket in templateData', async () => {
    const prisma = makePrisma([
      makeRow('relevance', 'evt.social', 0.7),
      { templateKey: 'other.event', templateData: { foo: 'bar' }, targetActorId: null },
      { templateKey: 'another', templateData: {}, targetActorId: null },
    ]);
    const job = new SocialScoreSummaryJob(prisma as any);

    const result = await job.run({ force: true });

    expect(result!.totalSocialPosts).toBe(1);
  });

  it('returns null when called within throttle window', async () => {
    const prisma = makePrisma([makeRow('relevance', 'evt.a', 0.5)]);
    const job = new SocialScoreSummaryJob(prisma as any);

    // First run seeds lastRunAt
    await job.run({ force: true });
    // Second run without force should be throttled
    const result = await job.run();

    expect(result).toBeNull();
    expect(prisma.systemPost.findMany).toHaveBeenCalledTimes(1);
  });
});
