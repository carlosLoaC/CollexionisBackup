import {
  getJsonSetting,
  getNumberSetting,
  getSimilarityThresholds,
  getStringSetting,
} from '../../src/algorithms/system-settings.util';

describe('system-settings.util', () => {
  const prisma = {
    systemSetting: {
      findUnique: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns number/string/json settings and uses fallback for invalid json', async () => {
    prisma.systemSetting.findUnique
      .mockResolvedValueOnce({ value: '42' })
      .mockResolvedValueOnce({ value: 'hello' })
      .mockResolvedValueOnce({ value: '{"x":1}' })
      .mockResolvedValueOnce({ value: '{invalid-json' });

    await expect(getNumberSetting(prisma as never, 'k-num-1', 10)).resolves.toBe(42);
    await expect(getStringSetting(prisma as never, 'k-str-1', 'fallback')).resolves.toBe('hello');
    await expect(getJsonSetting(prisma as never, 'k-json-1', { x: 0 })).resolves.toEqual({ x: 1 });
    await expect(getJsonSetting(prisma as never, 'k-json-2', { x: 7 })).resolves.toEqual({ x: 7 });
  });

  it('resolves similarity thresholds with entity overrides', async () => {
    prisma.systemSetting.findUnique
      .mockResolvedValueOnce({ value: '0.4' })
      .mockResolvedValueOnce({ value: '0.55' })
      .mockResolvedValueOnce({ value: '0.75' })
      .mockResolvedValueOnce({ value: '0.3' })
      .mockResolvedValueOnce({ value: '0.6' })
      .mockResolvedValueOnce({ value: '0.8' });

    await expect(getSimilarityThresholds(prisma as never, 'collection')).resolves.toEqual({
      autoApproveMax: 0.3,
      publisherReviewMin: 0.6,
      communityVotingMin: 0.8,
    });
  });
});
