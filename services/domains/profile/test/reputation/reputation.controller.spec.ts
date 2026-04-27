import { ReputationController } from '../../src/reputation/reputation.controller';

describe('ReputationController', () => {
  const reputationService = {
    getReputation: jest.fn(),
    getReputationStats: jest.fn(),
    getLeaderboard: jest.fn(),
    getActorsWithBadge: jest.fn(),
    updateReputation: jest.fn(),
    recordCompletedTransaction: jest.fn(),
    incrementTrustScore: jest.fn(),
  };

  let controller: ReputationController;

  beforeEach(() => {
    jest.clearAllMocks();
    controller = new ReputationController(reputationService as never);
  });

  it('returns no-reputation message when not found', async () => {
    reputationService.getReputation.mockResolvedValue(null);

    await expect(controller.getReputation('actor-1')).resolves.toEqual({ message: 'No reputation found' });
  });

  it('returns reputation payload when found', async () => {
    reputationService.getReputation.mockResolvedValue({ actorId: 'actor-1', trustScore: 90 });

    await expect(controller.getReputation('actor-1')).resolves.toEqual({ actorId: 'actor-1', trustScore: 90 });
  });

  it('returns overall stats', async () => {
    reputationService.getReputationStats.mockResolvedValue({ averageRating: 4.8 });

    await expect(controller.getOverallScore('actor-1')).resolves.toEqual({
      score: 4.8,
      stats: { averageRating: 4.8 },
    });
  });

  it('delegates leaderboard and badge filters', async () => {
    reputationService.getLeaderboard.mockResolvedValue([{ actorId: 'a1' }]);
    reputationService.getActorsWithBadge.mockResolvedValue([{ actorId: 'a2' }]);

    await expect(controller.getTopActors(5)).resolves.toEqual([{ actorId: 'a1' }]);
    await expect(controller.getActorsWithBadge('trusted')).resolves.toEqual([{ actorId: 'a2' }]);
    expect(reputationService.getLeaderboard).toHaveBeenCalledWith(5);
  });

  it('parses leaderboard limit from query input and applies default', async () => {
    reputationService.getLeaderboard.mockResolvedValue([{ actorId: 'a1' }]);

    await expect(controller.getTopActors('12' as never)).resolves.toEqual([{ actorId: 'a1' }]);
    await expect(controller.getTopActors(undefined as never)).resolves.toEqual([{ actorId: 'a1' }]);

    expect(reputationService.getLeaderboard).toHaveBeenNthCalledWith(1, 12);
    expect(reputationService.getLeaderboard).toHaveBeenNthCalledWith(2, 10);
  });

  it('delegates update/completed transaction/increment trust score', async () => {
    reputationService.updateReputation.mockResolvedValue({ ok: true });
    reputationService.recordCompletedTransaction.mockResolvedValue({ ok: true });
    reputationService.incrementTrustScore.mockResolvedValue({ ok: true });

    await expect(controller.updateReputation('actor-1', { trustScore: 80 })).resolves.toEqual({ ok: true });
    await expect(controller.incrementCompletedTransactions('actor-1')).resolves.toEqual({ ok: true });
    await expect(controller.incrementTrustScore('actor-1', '7' as never, 'manual')).resolves.toEqual({ ok: true });
    await expect(controller.incrementTrustScore('actor-1', undefined as never, undefined)).resolves.toEqual({ ok: true });

    expect(reputationService.incrementTrustScore).toHaveBeenCalledWith('actor-1', 7, 'manual');
    expect(reputationService.incrementTrustScore).toHaveBeenCalledWith('actor-1', 5, undefined);
  });
});
