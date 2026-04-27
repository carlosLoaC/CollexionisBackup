import {
  calculateRarityFromSignals,
  calculateValueSummary,
  getRarityWeight,
} from '../../src/algorithms/rarity-valuation.util';

describe('rarity-valuation.util', () => {
  const prisma = {
    systemSetting: {
      findUnique: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('calculates rarity from configured signals and allowed buckets', async () => {
    prisma.systemSetting.findUnique
      .mockResolvedValueOnce({ value: '["common","rare","legendary"]' })
      .mockResolvedValueOnce({ value: '{"ownerWeight":0.35,"listingWeight":0.2,"popularityWeight":0.2,"valueWeight":0.25}' });

    const rarity = await calculateRarityFromSignals(prisma as never, {
      totalOwners: 2,
      totalListings: 1,
      popularityScore: 95,
      estimatedValue: 10000,
    });

    expect(['common', 'rare', 'legendary']).toContain(rarity);
  });

  it('returns sane summary values and nulls when no positive values', async () => {
    prisma.systemSetting.findUnique.mockResolvedValueOnce({ value: '1.2' }).mockResolvedValueOnce({ value: '1.0' });

    await expect(calculateValueSummary(prisma as never, [10, 20, null, undefined])).resolves.toEqual({
      min: 12,
      max: 24,
      avg: 18,
    });

    await expect(calculateValueSummary(prisma as never, [null, 0, undefined])).resolves.toEqual({
      min: null,
      max: null,
      avg: null,
    });
  });

  it('resolves rarity weight using configured map and unknown fallback', async () => {
    prisma.systemSetting.findUnique
      .mockResolvedValueOnce({ value: '{"legendary":99,"common":1}' })
      .mockResolvedValueOnce({ value: '{"legendary":99,"common":1}' });

    await expect(getRarityWeight(prisma as never, 'legendary')).resolves.toBe(99);
    await expect(getRarityWeight(prisma as never, 'unknown')).resolves.toBe(0);
  });
});
