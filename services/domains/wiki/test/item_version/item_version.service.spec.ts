import { BadRequestException } from '@nestjs/common';

jest.mock('../../src/algorithms/rarity-valuation.util', () => ({
  calculateRarityFromSignals: jest.fn().mockResolvedValue('RARE'),
  calculateValueSummary: jest.fn().mockResolvedValue({ avg: 10, min: 5, max: 20 }),
}));

jest.mock('../../src/algorithms/system-settings.util', () => ({
  getSimilarityThresholds: jest.fn().mockResolvedValue({ block: 0.9, review: 0.7 }),
}));

jest.mock('../../src/wiki_suggestions/suggestion-similarity.util', () => ({
  evaluateSuggestionSimilarity: jest.fn().mockResolvedValue({ decision: 'APPROVE', matches: [] }),
}));

jest.mock('../../src/wiki_suggestions/wiki-template-state-machine.util', () => ({
  resolveWikiCreationStateFromSimilarity: jest.fn().mockReturnValue({ status: 'APPROVED' }),
}));

jest.mock('../../src/wiki-image.util', () => ({
  attachCatalogImages: jest.fn((x) => x),
  buildCatalogImagesPayload: jest.fn(),
  hasCatalogImageMutation: jest.fn(),
}));

import {
  attachCatalogImages,
  buildCatalogImagesPayload,
  hasCatalogImageMutation,
} from '../../src/wiki-image.util';
import { evaluateSuggestionSimilarity } from '../../src/wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../../src/wiki_suggestions/wiki-template-state-machine.util';
import { ItemVersionService } from '../../src/item_version/item_version.service';

describe('ItemVersionService', () => {
  const prisma = {
    itemVersion: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    itemVersionImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  let service: ItemVersionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ItemVersionService(prisma as never);
    (attachCatalogImages as jest.Mock).mockImplementation((x) => x);
    (hasCatalogImageMutation as jest.Mock).mockReturnValue(false);
    (buildCatalogImagesPayload as jest.Mock).mockReturnValue([]);
    (evaluateSuggestionSimilarity as jest.Mock).mockResolvedValue({ decision: 'APPROVE', matches: [] });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({ status: 'APPROVED' });
  });

  it('findAll and findById enrich versions', async () => {
    prisma.itemVersion.findMany.mockResolvedValue([{ id: 'v1' }]);
    prisma.itemVersion.findUnique.mockResolvedValue({ id: 'v2' });

    await expect(service.findAll('item-1')).resolves.toEqual([{ id: 'v1' }]);
    await expect(service.findById('v2')).resolves.toEqual({ id: 'v2' });
  });

  it('create persists and reloads a version', async () => {
    prisma.itemVersion.findMany.mockResolvedValue([]);
    prisma.itemVersion.create.mockResolvedValue({ id: 'v1' });
    prisma.itemVersion.findUnique.mockResolvedValue({ id: 'v1', versionName: 'Base' });

    const result = await service.create({ itemId: 'item-1', versionName: 'Base', estimatedValue: 12 }, 'actor-1');

    expect(prisma.itemVersion.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          itemId: 'item-1',
          versionName: 'Base',
          suggestedBy: 'actor-1',
        }),
      }),
    );
    expect(result).toEqual({ id: 'v1', versionName: 'Base' });
  });

  it('update writes and reloads version', async () => {
    prisma.itemVersion.update.mockResolvedValue({ id: 'v1' });
    prisma.itemVersion.findUnique.mockResolvedValue({ id: 'v1', versionName: 'Updated' });

    await expect(service.update('v1', { versionName: 'Updated' })).resolves.toEqual({ id: 'v1', versionName: 'Updated' });
  });

  it('create clears imageUrl when catalog image mutation is empty', async () => {
    (hasCatalogImageMutation as jest.Mock).mockReturnValue(true);
    (buildCatalogImagesPayload as jest.Mock).mockReturnValue([]);
    prisma.itemVersion.findMany.mockResolvedValue([]);
    prisma.itemVersion.create.mockResolvedValue({ id: 'v1' });
    prisma.itemVersion.findUnique.mockResolvedValue({ id: 'v1' });

    await service.create({ itemId: 'item-1', versionName: 'Base', estimatedValue: 10, catalogImages: [] }, 'actor-1');

    expect(prisma.itemVersionImage.deleteMany).toHaveBeenCalledWith({ where: { itemVersionId: 'v1' } });
    expect(prisma.itemVersion.update).toHaveBeenCalledWith({ where: { id: 'v1' }, data: { imageUrl: null } });
  });

  it('update persists version catalog images and sets primary image url', async () => {
    (hasCatalogImageMutation as jest.Mock).mockReturnValue(true);
    (buildCatalogImagesPayload as jest.Mock).mockReturnValue([
      { url: 'https://img/v1.png', thumbnailUrl: null, altText: null, caption: null, sortOrder: 0, isPrimary: true },
      { url: 'https://img/v2.png', thumbnailUrl: null, altText: null, caption: null, sortOrder: 1, isPrimary: false },
    ]);
    prisma.itemVersion.update.mockResolvedValue({ id: 'v1' });
    prisma.itemVersion.findUnique.mockResolvedValue({ id: 'v1', versionName: 'Updated' });

    await service.update('v1', { versionName: 'Updated', catalogImages: [{ url: 'https://img/v1.png' }] });

    expect(prisma.itemVersionImage.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.itemVersion.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'v1' },
        data: { imageUrl: 'https://img/v1.png' },
      }),
    );
  });

  it('updateWithSuggestionLogic throws when version is missing', async () => {
    prisma.itemVersion.findUnique.mockResolvedValueOnce(null);

    await expect(service.updateWithSuggestionLogic('missing', {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updateWithSuggestionLogic applies direct updates when fields are empty', async () => {
    prisma.itemVersion.findUnique.mockResolvedValueOnce({
      id: 'v1',
      versionName: '',
      versionCode: null,
      description: null,
      imageUrl: null,
      rarity: null,
      colorVariant: null,
      finish: null,
      serialNumberRange: null,
      autographDetails: null,
      gradingService: null,
      gradeValue: null,
      estimatedValue: null,
      currency: null,
      numberingType: null,
      numberingRange: null,
      catalogImages: [],
    });
    prisma.itemVersion.findUnique.mockResolvedValueOnce({ id: 'v1', versionName: 'Now set' });
    const updateSpy = jest.spyOn(service, 'update').mockResolvedValue({ id: 'v1' } as never);

    const result = await service.updateWithSuggestionLogic('v1', { versionName: 'Now set' });

    expect(updateSpy).toHaveBeenCalledWith('v1', expect.objectContaining({ versionName: 'Now set' }));
    expect(result).toEqual({ id: 'v1', versionName: 'Now set' });
  });

  it('updateWithSuggestionLogic throws when governance suggestion call fails', async () => {
    prisma.itemVersion.findUnique.mockResolvedValue({
      id: 'v1',
      versionName: 'already set',
      versionCode: 'A',
      description: 'x',
      imageUrl: null,
      rarity: 'COMMON',
      colorVariant: 'red',
      finish: 'glossy',
      serialNumberRange: '1-10',
      autographDetails: 'none',
      gradingService: 'PSA',
      gradeValue: '10',
      estimatedValue: 99,
      currency: 'USD',
      numberingType: 'NUMBERED',
      numberingRange: '1-99',
      catalogImages: [],
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: jest.fn().mockResolvedValue('boom'),
    } as never);

    await expect(service.updateWithSuggestionLogic('v1', { versionName: 'new name' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('delete delegates to prisma', async () => {
    prisma.itemVersion.delete.mockResolvedValue({ id: 'v1' });
    await expect(service.delete('v1')).resolves.toEqual({ id: 'v1' });
  });

  it('generateSlug normalizes version names', () => {
    expect((service as any).generateSlug('  Silver *** Prizm  ')).toBe('silver-prizm');
  });
});
