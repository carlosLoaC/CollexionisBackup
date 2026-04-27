import { NotFoundException } from '@nestjs/common';
import { ReputationService } from '../../src/reputation/reputation.service';

type ReputationRow = {
  UserId: string;
  TrustScore: number;
  Badges: string[];
  TotalTransactions: number;
  CompletedOffers: number;
  CancelledOffers: number;
  UpdatedAt: Date;
};

const buildReputation = (partial?: Partial<ReputationRow>): ReputationRow => ({
  UserId: 'actor-1',
  TrustScore: 50,
  Badges: [],
  TotalTransactions: 0,
  CompletedOffers: 0,
  CancelledOffers: 0,
  UpdatedAt: new Date('2026-01-01T00:00:00.000Z'),
  ...partial,
});

describe('ReputationService', () => {
  const prisma = {
    actor: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
    },
    reputation: {
      findUnique: jest.fn(),
      findMany: jest.fn(),
      update: jest.fn(),
      create: jest.fn(),
    },
    review: {
      count: jest.fn(),
      aggregate: jest.fn(),
    },
    actorReputationEvent: {
      create: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  let service: ReputationService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ReputationService(prisma as never);
    prisma.actor.findUnique.mockResolvedValue({ id: 'actor-1' });
  });

  it('throws when actor does not exist', async () => {
    prisma.actor.findUnique.mockResolvedValue(null);

    await expect(service.getReputation('missing')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('gets reputation when actor exists', async () => {
    prisma.reputation.findUnique.mockResolvedValue(buildReputation());

    await expect(service.getReputation('actor-1')).resolves.toEqual(buildReputation());
  });

  it('updates reputation manually and records event', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 40, Badges: ['A'] })),
        update: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 80, Badges: ['B'] })),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-1' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.updateReputation('actor-1', {
      trustScore: 80,
      badges: ['B'],
      reason: 'manual adjust',
    });

    expect(result.TrustScore).toBe(80);
    expect(tx.actorReputationEvent.create).toHaveBeenCalled();
  });

  it('updates reputation without creating event when trust score does not change', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 80, Badges: ['B'] })),
        update: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 80, Badges: ['C'] })),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-no-delta' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.updateReputation('actor-1', {
      trustScore: 80,
      badges: ['C'],
    });

    expect(result.Badges).toEqual(['C']);
    expect(tx.actor.update).toHaveBeenCalled();
    expect(tx.actorReputationEvent.create).not.toHaveBeenCalled();
  });

  it('keeps existing badges when manual update does not provide badges', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 55, Badges: ['KEEP_ME'] })),
        update: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 60, Badges: ['KEEP_ME'] })),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-keep-badges' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.updateReputation('actor-1', { trustScore: 60 });

    expect(result.Badges).toEqual(['KEEP_ME']);
    expect(tx.reputation.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ Badges: ['KEEP_ME'] }),
      }),
    );
  });

  it('increments trust score with source metadata', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 75 })),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 80 })),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-2' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.incrementTrustScore('actor-1', 5, 'bonus');

    expect(result.TrustScore).toBe(80);
    expect(tx.actorReputationEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source: 'profile.reputation.increment', delta: 5 }),
      }),
    );
  });

  it('creates reputation row on increment when missing and uses decrement source for negative amount', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(null),
        create: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 50 })),
        update: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 45 })),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-dec-1' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.incrementTrustScore('actor-1', -5);

    expect(tx.reputation.create).toHaveBeenCalled();
    expect(result.TrustScore).toBe(45);
    expect(tx.actorReputationEvent.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ source: 'profile.reputation.decrement', delta: -5 }),
      }),
    );
  });

  it('records completed transaction, updates counters and badges', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 88, TotalTransactions: 9, CompletedOffers: 9, Badges: [] }),
        ),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 93, TotalTransactions: 10, CompletedOffers: 10, Badges: ['VERIFIED'] }),
        ),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-3' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.recordCompletedTransaction('actor-1');

    expect(result.TotalTransactions).toBe(10);
    expect(result.Badges).toContain('VERIFIED');
  });

  it('records completed transaction without trust bonus when count is not multiple of ten', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 70, TotalTransactions: 8, CompletedOffers: 8, Badges: [] }),
        ),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 70, TotalTransactions: 9, CompletedOffers: 9, Badges: [] }),
        ),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn(),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.recordCompletedTransaction('actor-1');

    expect(result.TrustScore).toBe(70);
    expect(tx.actorReputationEvent.create).not.toHaveBeenCalled();
  });

  it('applies advanced badge thresholds at 50 and 100 transactions', async () => {
    const tx50 = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 70, TotalTransactions: 49, CompletedOffers: 49, Badges: ['VERIFIED'] }),
        ),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 75, TotalTransactions: 50, CompletedOffers: 50, Badges: ['VERIFIED', 'TOP_TRADER'] }),
        ),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-50' }),
      },
    };

    prisma.$transaction.mockImplementationOnce(async (callback: (transaction: typeof tx50) => Promise<unknown>) =>
      callback(tx50),
    );

    const at50 = await service.recordCompletedTransaction('actor-1');
    expect(at50.Badges).toContain('TOP_TRADER');

    const tx100 = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 80, TotalTransactions: 99, CompletedOffers: 99, Badges: ['VERIFIED', 'TOP_TRADER'] }),
        ),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 85, TotalTransactions: 100, CompletedOffers: 100, Badges: ['VERIFIED', 'TOP_TRADER', 'FAIR_DEALER'] }),
        ),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-100' }),
      },
    };

    prisma.$transaction.mockImplementationOnce(async (callback: (transaction: typeof tx100) => Promise<unknown>) =>
      callback(tx100),
    );

    const at100 = await service.recordCompletedTransaction('actor-1');
    expect(at100.Badges).toContain('FAIR_DEALER');
  });

  it('records cancelled offers with stronger penalty after threshold', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 70, CancelledOffers: 6 }),
        ),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue(
          buildReputation({ TrustScore: 68, CancelledOffers: 7 }),
        ),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-4' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    const result = await service.recordCancelledOffer('actor-1');

    expect(result.TrustScore).toBe(68);
  });

  it('maps trust level to 1 for low scores', async () => {
    const tx = {
      reputation: {
        findUnique: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 1, CancelledOffers: 0 })),
        create: jest.fn(),
        update: jest.fn().mockResolvedValue(buildReputation({ TrustScore: 0, CancelledOffers: 1 })),
      },
      actor: {
        update: jest.fn().mockResolvedValue({ id: 'actor-1' }),
      },
      actorReputationEvent: {
        create: jest.fn().mockResolvedValue({ id: 'evt-low' }),
      },
    };
    prisma.$transaction.mockImplementation(async (callback: (transaction: typeof tx) => Promise<unknown>) =>
      callback(tx),
    );

    await service.recordCancelledOffer('actor-1');

    expect(tx.actor.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ trustLevel: 1 }),
      }),
    );
  });

  it('returns reputation stats and defaults avg to zero', async () => {
    prisma.reputation.findUnique.mockResolvedValue(buildReputation());
    prisma.review.count.mockResolvedValue(3);
    prisma.review.aggregate.mockResolvedValue({ _avg: { Rating: null } });

    await expect(service.getReputationStats('actor-1')).resolves.toEqual({
      reputation: buildReputation(),
      reviewCount: 3,
      averageRating: 0,
    });
  });

  it('returns non-zero average rating when review aggregate has value', async () => {
    prisma.reputation.findUnique.mockResolvedValue(buildReputation());
    prisma.review.count.mockResolvedValue(5);
    prisma.review.aggregate.mockResolvedValue({ _avg: { Rating: 4.6 } });

    await expect(service.getReputationStats('actor-1')).resolves.toEqual(
      expect.objectContaining({ reviewCount: 5, averageRating: 4.6 }),
    );
  });

  it('returns leaderboard and badge filtered actors with summaries', async () => {
    const rows = [buildReputation({ UserId: 'actor-1' })];
    prisma.reputation.findMany.mockResolvedValueOnce(rows).mockResolvedValueOnce(rows);
    prisma.actor.findMany.mockResolvedValue([
      { id: 'actor-1', profile: { id: 'p1' }, organization: null },
    ]);

    const leaderboard = await service.getLeaderboard(500);
    expect(leaderboard).toHaveLength(1);
    expect(prisma.reputation.findMany).toHaveBeenNthCalledWith(
      1,
      expect.objectContaining({ take: 100 }),
    );

    await expect(service.getActorsWithBadge('  ')).resolves.toEqual([]);
    const badgeResult = await service.getActorsWithBadge('VERIFIED');
    expect(badgeResult[0]).toEqual(expect.objectContaining({ actor: expect.objectContaining({ id: 'actor-1' }) }));
  });

  it('returns empty leaderboard summaries when there are no rows', async () => {
    prisma.reputation.findMany.mockResolvedValueOnce([]);
    const leaderboard = await service.getLeaderboard(undefined as any);
    expect(leaderboard).toEqual([]);
    expect(prisma.actor.findMany).not.toHaveBeenCalled();
  });

  it('returns actor as null when no actor summary exists for reputation row', async () => {
    const rows = [buildReputation({ UserId: 'actor-missing' })];
    prisma.reputation.findMany.mockResolvedValueOnce(rows);
    prisma.actor.findMany.mockResolvedValueOnce([]);

    const leaderboard = await service.getLeaderboard(1);

    expect(leaderboard).toEqual([
      expect.objectContaining({
        UserId: 'actor-missing',
        actor: null,
      }),
    ]);
  });
});
