import type { SocialEventEnvelope } from '@collexionis/lib/contracts';
import { SocialEventPublisherJob } from '../../src/jobs/social-event-publisher.job';

describe('SocialEventPublisherJob', () => {
  const baseEvent = (overrides?: Partial<SocialEventEnvelope>): SocialEventEnvelope => ({
    eventId: 'event-1',
    eventType: 'governance.wiki_entity_approved',
    sourceDomain: 'wiki',
    entityType: 'collection',
    entityId: 'col-1',
    occurredAt: new Date().toISOString(),
    priority: 'P1',
    confidenceScore: 1,
    dedupeKey: 'dedupe-1',
    payload: { entityName: 'Collection One' },
    ...overrides,
  });

  const makePrisma = () => ({
    actor: {
      findFirst: jest.fn().mockResolvedValue({ id: 'system-actor' }),
    },
    systemPost: {
      findMany: jest.fn().mockResolvedValue([]),
      create: jest.fn().mockResolvedValue({ id: 'sp-1' }),
    },
    post: {
      create: jest.fn().mockResolvedValue({ id: 'post-1' }),
    },
    publisher: { findMany: jest.fn().mockResolvedValue([]) },
    collectionTag: { findMany: jest.fn().mockResolvedValue([]) },
    collection: { findMany: jest.fn().mockResolvedValue([]) },
    item: { findMany: jest.fn().mockResolvedValue([]) },
    itemVersion: { findMany: jest.fn().mockResolvedValue([]) },
    tradingTransaction: {
      findMany: jest.fn().mockResolvedValue([]),
      count: jest.fn().mockResolvedValue(0),
    },
    userCollection: { findMany: jest.fn().mockResolvedValue([]) },
    userItem: { findMany: jest.fn().mockResolvedValue([]) },
    userItemVersion: { findMany: jest.fn().mockResolvedValue([]) },
    wishlist: { findMany: jest.fn().mockResolvedValue([]) },
  });

  it('skips candidates already published inside cooldown window', async () => {
    const prisma = makePrisma();
    prisma.systemPost.findMany.mockResolvedValueOnce([{ templateData: { dedupeKey: 'dedupe-1' } }]);
    const job = new SocialEventPublisherJob(prisma as any);

    const result = await job.run({
      events: [
        baseEvent({ dedupeKey: 'dedupe-1', eventId: 'event-1' }),
        baseEvent({ dedupeKey: 'dedupe-2', eventId: 'event-2', entityId: 'col-2' }),
      ],
    });

    expect(result.scanned).toBe(2);
    expect(result.published).toBe(1);
    expect(result.skipped).toBe(1);
    expect(result.errors).toBe(0);
    expect(prisma.systemPost.create).toHaveBeenCalledTimes(1);
    expect(prisma.post.create).toHaveBeenCalledTimes(1);
  });

  it('stores dedupe metadata in templateData when publishing', async () => {
    const prisma = makePrisma();
    const job = new SocialEventPublisherJob(prisma as any);

    await job.run({
      events: [baseEvent({ dedupeKey: 'my-dedupe-key', eventId: 'evt-xyz' })],
    });

    expect(prisma.systemPost.create).toHaveBeenCalledTimes(1);
    const createArg = prisma.systemPost.create.mock.calls[0][0];
    expect(createArg.data.templateData.dedupeKey).toBe('my-dedupe-key');
    expect(createArg.data.templateData.eventId).toBe('evt-xyz');
    expect(createArg.data.templateData.distributionBucket).toBe('adjacent');
    expect(createArg.data.templateData.audienceHint.mode).toBe('global');
    expect(createArg.data.templateData.audienceHint.reason).toBe('ecosystem-discovery');
    expect(createArg.data.templateData.rankingSeedScore).toBeGreaterThan(0);
  });

  it('applies 70-20-10 mix when queue exceeds maxEvents', async () => {
    const prisma = makePrisma();
    const job = new SocialEventPublisherJob(prisma as any);

    const now = Date.now();
    const relevance = Array.from({ length: 8 }, (_, i) =>
      baseEvent({
        eventId: `rel-${i}`,
        dedupeKey: `rel-${i}`,
        eventType: 'trading.first_trade_completed',
        occurredAt: new Date(now - i * 1000).toISOString(),
      }),
    );
    const adjacent = Array.from({ length: 3 }, (_, i) =>
      baseEvent({
        eventId: `adj-${i}`,
        dedupeKey: `adj-${i}`,
        eventType: 'governance.wiki_entity_approved',
        occurredAt: new Date(now - (10000 + i * 1000)).toISOString(),
      }),
    );
    const exploration = Array.from({ length: 3 }, (_, i) =>
      baseEvent({
        eventId: `exp-${i}`,
        dedupeKey: `exp-${i}`,
        eventType: 'governance.metadata_corrected',
        occurredAt: new Date(now - (20000 + i * 1000)).toISOString(),
      }),
    );

    await job.run({
      events: [...relevance, ...adjacent, ...exploration],
      maxEvents: 10,
    });

    expect(prisma.systemPost.create).toHaveBeenCalledTimes(10);
    const selectedBuckets = prisma.systemPost.create.mock.calls.map(
      (call: Array<any>) => call[0].data.templateData.distributionBucket,
    );
    const relevanceCount = selectedBuckets.filter((bucket: string) => bucket === 'relevance').length;
    const adjacentCount = selectedBuckets.filter((bucket: string) => bucket === 'adjacent').length;
    const explorationCount = selectedBuckets.filter((bucket: string) => bucket === 'exploration').length;

    expect(relevanceCount).toBe(7);
    expect(adjacentCount).toBe(2);
    expect(explorationCount).toBe(1);
  });

  it('materializes targeted actor system posts from ownership proximity', async () => {
    const prisma = makePrisma();
    prisma.userCollection.findMany.mockResolvedValueOnce([{ UserId: 'actor-a' }, { UserId: 'actor-b' }]);
    prisma.wishlist.findMany.mockResolvedValueOnce([{ ActorId: 'actor-c' }]);
    const job = new SocialEventPublisherJob(prisma as any);

    await job.run({
      events: [
        baseEvent({
          eventId: 'owned-event',
          dedupeKey: 'owned-dedupe',
          entityType: 'collection',
          entityId: 'col-99',
          eventType: 'governance.wiki_entity_approved',
        }),
      ],
    });

    expect(prisma.systemPost.create).toHaveBeenCalledTimes(3);
    const targetIds = prisma.systemPost.create.mock.calls.map((call: Array<any>) => call[0].data.targetActorId);
    expect(targetIds).toEqual(['actor-a', 'actor-b', 'actor-c']);
  });

  it('suppresses global post for relevance-targeted events', async () => {
    const prisma = makePrisma();
    const job = new SocialEventPublisherJob(prisma as any);

    await job.run({
      events: [
        baseEvent({
          eventId: 'trade-targeted',
          dedupeKey: 'trade-targeted',
          eventType: 'trading.first_trade_completed',
          entityType: 'trade',
          entityId: 'trade-1',
          payload: { initiatorUserId: 'actor-init', counterpartyUserId: 'actor-cp' },
        }),
      ],
    });

    expect(prisma.systemPost.create).toHaveBeenCalledTimes(2);
    expect(prisma.post.create).not.toHaveBeenCalled();
  });
});
