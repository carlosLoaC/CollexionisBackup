import { BadRequestException } from '@nestjs/common';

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
import { ItemService } from '../../src/item/item.service';

describe('ItemService', () => {
  const prisma = {
    item: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    itemImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  let service: ItemService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new ItemService(prisma as never);
    (attachCatalogImages as jest.Mock).mockImplementation((x) => x);
    (hasCatalogImageMutation as jest.Mock).mockReturnValue(false);
    (buildCatalogImagesPayload as jest.Mock).mockReturnValue([]);
    (evaluateSuggestionSimilarity as jest.Mock).mockResolvedValue({ decision: 'APPROVE', matches: [] });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({ status: 'APPROVED' });
  });

  it('findAll and findById enrich entities', async () => {
    prisma.item.findMany.mockResolvedValue([{ id: 'i1' }]);
    prisma.item.findUnique.mockResolvedValue({ id: 'i2' });

    await expect(service.findAll('c1')).resolves.toEqual([{ id: 'i1' }]);
    await expect(service.findById('i2')).resolves.toEqual({ id: 'i2' });
  });

  it('create persists item and reloads it', async () => {
    prisma.item.findMany.mockResolvedValue([]);
    prisma.item.create.mockResolvedValue({ id: 'i1' });
    prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'Item 1' });

    const result = await service.create({ collectionId: 'c1', name: 'Item 1' }, 'actor-1');

    expect(prisma.item.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          collectionId: 'c1',
          name: 'Item 1',
          suggestedBy: 'actor-1',
        }),
      }),
    );
    expect(result).toEqual({ id: 'i1', name: 'Item 1' });
  });

  it('update writes and reloads item', async () => {
    prisma.item.update.mockResolvedValue({ id: 'i1' });
    prisma.item.findUnique.mockResolvedValue({ id: 'i1', name: 'Updated' });

    await expect(service.update('i1', { name: 'Updated' })).resolves.toEqual({ id: 'i1', name: 'Updated' });
  });

  it('create clears imageUrl when mutation is requested with empty image payload', async () => {
    (hasCatalogImageMutation as jest.Mock).mockReturnValue(true);
    (buildCatalogImagesPayload as jest.Mock).mockReturnValue([]);
    prisma.item.findMany.mockResolvedValue([]);
    prisma.item.create.mockResolvedValue({ id: 'i1' });
    prisma.item.findUnique.mockResolvedValue({ id: 'i1', versions: [] });

    await service.create({ collectionId: 'c1', name: 'Item 1', catalogImages: [] }, 'actor-1');

    expect(prisma.itemImage.deleteMany).toHaveBeenCalledWith({ where: { itemId: 'i1' } });
    expect(prisma.item.update).toHaveBeenCalledWith({ where: { id: 'i1' }, data: { imageUrl: null } });
  });

  it('update persists catalog images and sets primary image url', async () => {
    (hasCatalogImageMutation as jest.Mock).mockReturnValue(true);
    (buildCatalogImagesPayload as jest.Mock).mockReturnValue([
      { url: 'https://img/1.png', thumbnailUrl: null, altText: null, caption: null, sortOrder: 0, isPrimary: true },
      { url: 'https://img/2.png', thumbnailUrl: null, altText: null, caption: null, sortOrder: 1, isPrimary: false },
    ]);
    prisma.item.update.mockResolvedValue({ id: 'i1' });
    prisma.item.findUnique.mockResolvedValue({ id: 'i1', versions: [] });

    await service.update('i1', { name: 'Updated', catalogImages: [{ url: 'https://img/1.png' }] });

    expect(prisma.itemImage.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.item.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'i1' },
        data: { imageUrl: 'https://img/1.png' },
      }),
    );
  });

  it('updateWithSuggestionLogic throws when item is missing', async () => {
    prisma.item.findUnique.mockResolvedValueOnce(null);

    await expect(service.updateWithSuggestionLogic('missing', {})).rejects.toBeInstanceOf(BadRequestException);
  });

  it('updateWithSuggestionLogic applies direct updates when fields are empty', async () => {
    prisma.item.findUnique.mockResolvedValueOnce({
      id: 'i1',
      name: '',
      description: null,
      number: null,
      rarity: null,
      imageUrl: null,
      subset: null,
      catalogImages: [],
    });
    prisma.item.findUnique.mockResolvedValueOnce({ id: 'i1', name: 'Now set' });
    const updateSpy = jest.spyOn(service, 'update').mockResolvedValue({ id: 'i1' } as never);

    const result = await service.updateWithSuggestionLogic('i1', { name: 'Now set' });

    expect(updateSpy).toHaveBeenCalledWith('i1', expect.objectContaining({ name: 'Now set' }));
    expect(result).toEqual({ id: 'i1', name: 'Now set' });
  });

  it('updateWithSuggestionLogic throws when governance suggestion call fails', async () => {
    prisma.item.findUnique.mockResolvedValue({
      id: 'i1',
      name: 'already set',
      description: 'x',
      number: '1',
      rarity: 'COMMON',
      imageUrl: null,
      subset: null,
      catalogImages: [],
    });

    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      status: 500,
      text: jest.fn().mockResolvedValue('boom'),
    } as never);

    await expect(service.updateWithSuggestionLogic('i1', { name: 'new name' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('delete delegates to prisma', async () => {
    prisma.item.delete.mockResolvedValue({ id: 'i1' });
    await expect(service.delete('i1')).resolves.toEqual({ id: 'i1' });
  });

  it('generateSlug normalizes names', () => {
    expect((service as any).generateSlug('  Rookie *** Card  ')).toBe('rookie-card');
  });
});
