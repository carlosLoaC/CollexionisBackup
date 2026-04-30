import { BadRequestException } from '@nestjs/common';
import { ContainerType, NumberingType } from '@collexionis/lib/prisma-client';

jest.mock('../../src/algorithms/system-settings.util', () => ({
  getSimilarityThresholds: jest.fn().mockResolvedValue({ block: 0.9, review: 0.7 }),
}));

jest.mock('../../src/wiki_suggestions/suggestion-similarity.util', () => ({
  evaluateSuggestionSimilarity: jest.fn().mockResolvedValue({ decision: 'APPROVE', matches: [] }),
  rankDocumentsByQuerySimilarity: jest.fn(),
}));

jest.mock('../../src/wiki_suggestions/wiki-template-state-machine.util', () => ({
  resolveWikiCreationStateFromSimilarity: jest.fn().mockReturnValue({ status: 'APPROVED' }),
}));

jest.mock('../../src/wiki-image.util', () => ({
  attachCatalogImages: jest.fn((x) => x),
  buildCatalogImagesPayload: jest.fn().mockReturnValue([]),
  hasCatalogImageMutation: jest.fn().mockReturnValue(false),
}));

import { CollectionService } from '../../src/collection/collection.service';
import {
  attachCatalogImages,
  buildCatalogImagesPayload,
  hasCatalogImageMutation,
} from '../../src/wiki-image.util';
import { evaluateSuggestionSimilarity, rankDocumentsByQuerySimilarity } from '../../src/wiki_suggestions/suggestion-similarity.util';
import { resolveWikiCreationStateFromSimilarity } from '../../src/wiki_suggestions/wiki-template-state-machine.util';

describe('CollectionService', () => {
  const prisma = {
    collection: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    item: {
      findMany: jest.fn(),
      findFirst: jest.fn(),
      create: jest.fn(),
      update: jest.fn(),
      delete: jest.fn(),
    },
    userCollection: {
      findMany: jest.fn(),
    },
    userItem: {
      findMany: jest.fn(),
    },
    actor: {
      findUnique: jest.fn(),
    },
    publisher: {
      findUnique: jest.fn(),
    },
    collectionType: {
      findUnique: jest.fn(),
    },
    collectionTag: {
      findUnique: jest.fn(),
    },
    collectionImage: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  let service: CollectionService;

  beforeEach(() => {
    jest.clearAllMocks();
    service = new CollectionService(prisma as never);
    (attachCatalogImages as jest.Mock).mockImplementation((x) => x);
    (evaluateSuggestionSimilarity as jest.Mock).mockResolvedValue({ decision: 'APPROVE', matches: [] });
    (resolveWikiCreationStateFromSimilarity as jest.Mock).mockReturnValue({ status: 'APPROVED' });
  });

  it('searchWithSimilarity returns safe default for invalid query', async () => {
    await expect(service.searchWithSimilarity('')).resolves.toEqual(
      expect.objectContaining({
        allowCreate: true,
        similarCollections: [],
      }),
    );
  });

  it('searchWithSimilarity handles database errors gracefully', async () => {
    prisma.collection.findMany.mockRejectedValue(new Error('db down'));

    await expect(service.searchWithSimilarity('nba')).resolves.toEqual(
      expect.objectContaining({
        allowCreate: true,
        similarCollections: [],
      }),
    );
  });

  it('searchWithSimilarity returns results for matching query', async () => {
    prisma.collection.findMany.mockResolvedValue([
      {
        id: 'c1',
        name: 'Panini Qatar',
        description: 'World cup stickers',
        collectionTag: { name: 'World Cup' },
      },
      {
        id: 'c2',
        name: 'Topps MLB',
        description: 'Baseball cards',
        collectionTag: { name: 'Baseball' },
      },
    ]);

    const result = await service.searchWithSimilarity('panini');

    expect(result.allowCreate).toBe(false);
    expect(result.similarCollections[0]).toEqual(expect.objectContaining({ id: 'c1' }));
  });

  it('findByIdWithInventory returns null when collection is missing', async () => {
    prisma.collection.findUnique.mockResolvedValue(null);

    await expect(service.findByIdWithInventory('c1', 'u1')).resolves.toBeNull();
  });

  it('getCollectionItemsWithInventory enriches ownership details', async () => {
    prisma.item.findMany.mockResolvedValue([{ id: 'item-1', versions: [] }]);
    prisma.userItem.findMany.mockResolvedValue([{ id: 'owned-1' }]);

    const result = await service.getCollectionItemsWithInventory('c1', 'u1');

    expect(result).toEqual([
      expect.objectContaining({
        id: 'item-1',
        isOwned: true,
        copiesCount: 1,
      }),
    ]);
  });

  it('patchTotalItemsAndMaterialize validates numeric input', async () => {
    await expect(service.patchTotalItemsAndMaterialize('c1', Number.NaN as never)).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('create validates required fields and references', async () => {
    await expect(service.create({})).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create({ name: 'A' })).rejects.toBeInstanceOf(BadRequestException);
    await expect(service.create({ name: 'A', collectionTypeId: 'ct1' })).rejects.toBeInstanceOf(BadRequestException);

    prisma.collection.findMany.mockResolvedValue([]);
    prisma.publisher.findUnique.mockResolvedValue(null);
    await expect(
      service.create({ name: 'A', collectionTypeId: 'ct1', publisherId: 'pub1' }),
    ).rejects.toBeInstanceOf(BadRequestException);

    prisma.publisher.findUnique.mockResolvedValue({ id: 'pub1' });
    prisma.collectionType.findUnique.mockResolvedValue(null);
    await expect(
      service.create({ name: 'A', collectionTypeId: 'ct1', publisherId: 'pub1' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('create rejects duplicated slug within same collection type', async () => {
    prisma.collection.findMany.mockResolvedValue([]);
    prisma.publisher.findUnique.mockResolvedValue({ id: 'pub1' });
    prisma.collectionType.findUnique.mockResolvedValue({ id: 'ct1' });
    prisma.collection.findFirst.mockResolvedValue({ id: 'existing', name: 'Existing' });

    await expect(
      service.create({ name: 'Duplicate', collectionTypeId: 'ct1', publisherId: 'pub1' }),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('create materializes item templates including container when configured', async () => {
    prisma.actor.findUnique.mockResolvedValue({ id: 'actor-1' });
    prisma.collection.findMany.mockResolvedValue([]);
    prisma.publisher.findUnique.mockResolvedValue({ id: 'pub1' });
    prisma.collectionType.findUnique.mockResolvedValue({ id: 'ct1' });
    prisma.collection.findFirst.mockResolvedValue(null);
    prisma.collection.create.mockResolvedValue({ id: 'c1', name: 'Album A' });
    prisma.collection.findUnique.mockResolvedValue({ id: 'c1', name: 'Album A' });
    prisma.item.create.mockResolvedValue({ id: 'i1' });

    await expect(
      service.create(
        {
          name: 'Album A',
          collectionTypeId: 'ct1',
          publisherId: 'pub1',
          totalItems: 2,
          hasContainer: true,
          containerType: 'ALBUM',
          numberingType: 'NUMBERED',
        },
        'actor-1',
      ),
    ).resolves.toEqual(expect.objectContaining({ id: 'c1' }));

    expect(prisma.item.create).toHaveBeenCalledTimes(3);
  });

  it('patch methods delegate normalization/materialization and return collection', async () => {
    prisma.collection.update.mockResolvedValue({ id: 'c1' });
    prisma.collection.findUnique.mockResolvedValue({ id: 'c1', name: 'Test' });

    const ensureSpy = jest.spyOn(service as any, 'ensureContainerItem').mockResolvedValue(undefined);
    const totalSpy = jest.spyOn(service as any, 'materializeCollectionItemCount').mockResolvedValue(undefined);
    const numberingSpy = jest.spyOn(service as any, 'materializeCollectionNumbering').mockResolvedValue(undefined);

    await expect(service.patchContainerTypeAndMaterialize('c1', 'BOX', 'actor-1')).resolves.toEqual({ id: 'c1', name: 'Test' });
    await expect(service.patchTotalItemsAndMaterialize('c1', 12, 'actor-1')).resolves.toEqual({ id: 'c1', name: 'Test' });
    await expect(service.patchNumberingTypeAndMaterialize('c1', 'CUSTOM')).resolves.toEqual({ id: 'c1', name: 'Test' });

    expect(ensureSpy).toHaveBeenCalled();
    expect(totalSpy).toHaveBeenCalledWith('c1', 12, 'actor-1');
    expect(numberingSpy).toHaveBeenCalledWith('c1', NumberingType.CUSTOM);
  });

  it('private normalization and numbering helpers return expected values', () => {
    const asAny = service as any;

    expect(asAny.normalizeContainerType('box')).toBe(ContainerType.BOX);
    expect(asAny.normalizeContainerType('unknown')).toBeNull();
    expect(asAny.normalizeNumberingType('invalid')).toBe(NumberingType.NONE);

    expect(asAny.buildItemNumber(3, NumberingType.NUMBERED)).toBe('3');
    expect(asAny.buildItemNumber(7, NumberingType.CUSTOM)).toBe('CUST-007');
    expect(asAny.buildItemNumber(1, NumberingType.ALPHANUMERIC)).toBe('A-001');

    expect(asAny.alphaIndex(1)).toBe('A');
    expect(asAny.alphaIndex(27)).toBe('AA');
    expect(asAny.containerTypeLabel(ContainerType.ALBUM)).toBe('Álbum');
  });

  it('materializeCollectionItemCount creates missing template items for NONE numbering', async () => {
    prisma.collection.findUnique.mockResolvedValue({ name: 'My Collection', numberingType: NumberingType.NONE });
    prisma.item.findMany.mockResolvedValue([{ id: 'i0', number: '0', createdAt: new Date(), name: 'Album' }]);
    prisma.item.create.mockResolvedValue({ id: 'new' });

    await (service as any).materializeCollectionItemCount('c1', 2, 'actor-1');

    expect(prisma.item.create).toHaveBeenCalledTimes(2);
    expect(prisma.item.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          collectionId: 'c1',
          number: null,
        }),
      }),
    );
  });

  it('materializeCollectionItemCount handles missing collection and numbered mode sync', async () => {
    prisma.collection.findUnique.mockResolvedValueOnce(null);
    await expect((service as any).materializeCollectionItemCount('missing', 2, 'actor-1')).rejects.toBeInstanceOf(
      BadRequestException,
    );

    prisma.collection.findUnique.mockResolvedValueOnce({ name: 'Set X', numberingType: NumberingType.NUMBERED });
    prisma.item.findMany.mockResolvedValueOnce([
      { id: 'zero', number: '0', createdAt: new Date(), name: 'Album' },
      { id: 'one', number: '1', createdAt: new Date(), name: 'Item 1' },
      { id: 'surplus', number: '5', createdAt: new Date(), name: 'Item 5' },
    ]);
    prisma.item.create.mockResolvedValue({ id: 'created' });
    prisma.item.delete.mockResolvedValue({ id: 'surplus' });

    await (service as any).materializeCollectionItemCount('c1', 3, 'actor-1');

    expect(prisma.item.create).toHaveBeenCalledTimes(2);
    expect(prisma.item.delete).toHaveBeenCalledWith({ where: { id: 'surplus' } });
  });

  it('materializeCollectionNumbering applies NONE and two-phase renumbering', async () => {
    prisma.item.findMany.mockResolvedValueOnce([
      { id: 'i0', number: '0', name: 'Album', createdAt: new Date() },
      { id: 'i1', number: '1', name: 'Item 1', createdAt: new Date() },
      { id: 'i2', number: '2', name: 'Custom Name', createdAt: new Date() },
    ]);
    prisma.item.update.mockResolvedValue({});

    await (service as any).materializeCollectionNumbering('c1', NumberingType.NONE);
    expect(prisma.item.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'i1' },
        data: expect.objectContaining({ number: null, name: 'Item 1' }),
      }),
    );

    prisma.item.findMany.mockResolvedValueOnce([
      { id: 'i1', number: '1', name: 'Item 1', createdAt: new Date() },
      { id: 'i2', number: '2', name: 'Item 2', createdAt: new Date() },
    ]);
    prisma.item.update.mockResolvedValue({});

    await (service as any).materializeCollectionNumbering('c1', NumberingType.CUSTOM);
    expect(prisma.item.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'i1' },
        data: expect.objectContaining({ number: expect.stringMatching(/^TMP-/) }),
      }),
    );
  });

  it('updateWithSuggestionLogic validates collection existence and governance failures', async () => {
    prisma.collection.findUnique.mockResolvedValueOnce(null);
    await expect(service.updateWithSuggestionLogic('missing', {}, 'actor')).rejects.toBeInstanceOf(BadRequestException);

    prisma.collection.findUnique.mockResolvedValueOnce({
      id: 'c1',
      name: 'existing',
      description: 'existing',
      year: 2024,
      edition: '1',
      series: 'A',
      totalItems: 10,
      numberingType: 'NUMBERED',
      containerType: 'ALBUM',
      rarity: 'COMMON',
      thumbnailUrl: 'x',
      imageUrl: 'y',
      officialUrl: 'z',
      catalogImages: [],
    });
    global.fetch = jest.fn().mockResolvedValue({ ok: false, status: 500, text: jest.fn().mockResolvedValue('boom') } as never);

    await expect(service.updateWithSuggestionLogic('c1', { name: 'new' }, 'actor')).rejects.toBeInstanceOf(
      BadRequestException,
    );
  });

  it('updateWithSuggestionLogic applies direct field and catalog image updates for empty values', async () => {
    prisma.collection.findUnique
      .mockResolvedValueOnce({
        id: 'c1',
        name: '',
        description: null,
        year: null,
        edition: null,
        series: null,
        totalItems: null,
        numberingType: null,
        containerType: null,
        rarity: null,
        thumbnailUrl: null,
        imageUrl: null,
        officialUrl: null,
        catalogImages: [],
      })
      .mockResolvedValueOnce({ id: 'c1', name: 'Now set' });

    (hasCatalogImageMutation as jest.Mock).mockReturnValue(true);
    (buildCatalogImagesPayload as jest.Mock).mockReturnValue([
      { url: 'https://img/1.png', thumbnailUrl: 'https://img/t1.png', isPrimary: true, sortOrder: 0 },
    ]);

    const updateSpy = jest.spyOn(service, 'update').mockResolvedValue({ id: 'c1' } as never);

    await expect(
      service.updateWithSuggestionLogic('c1', { name: 'Now set', imageUrl: 'https://img/1.png' }, 'actor'),
    ).resolves.toEqual(expect.objectContaining({ id: 'c1' }));

    expect(updateSpy).toHaveBeenCalled();
  });

  it('detectDuplicatesOnCreate returns ranked duplicates and handles unexpected errors', async () => {
    prisma.collection.findMany.mockResolvedValue([{ id: 'c1', name: 'Panini', publisher: { name: 'Panini' } }]);
    (rankDocumentsByQuerySimilarity as jest.Mock).mockReturnValue([
      { id: 'c1', name: 'Panini', publisher: { name: 'Panini' }, similarity_score: 0.92 },
    ]);

    const result = await service.detectDuplicatesOnCreate({ name: 'Panini WC' });
    expect(result.hasDuplicates).toBe(true);
    expect(result.potentialDuplicates[0]).toEqual(expect.objectContaining({ id: 'c1' }));

    prisma.collection.findMany.mockRejectedValue(new Error('db down'));
    await expect(service.detectDuplicatesOnCreate({ name: 'x' })).resolves.toEqual(
      expect.objectContaining({ hasDuplicates: false }),
    );
  });

  it('findById, findAll and getCollectionItemsWithInventory without userId return enriched graphs', async () => {
    prisma.collection.findUnique.mockResolvedValue({ id: 'c1', items: [] });
    prisma.collection.findMany.mockResolvedValue([{ id: 'c1', items: [] }]);
    prisma.item.findMany.mockResolvedValue([{ id: 'i1', versions: [] }]);

    await expect(service.findById('c1')).resolves.toEqual({ id: 'c1', items: [] });
    await expect(service.findAll()).resolves.toEqual([{ id: 'c1', items: [] }]);
    await expect(service.getCollectionItemsWithInventory('c1')).resolves.toEqual([{ id: 'i1', versions: [] }]);
  });

  it('update and delete delegate to prisma and return refreshed data', async () => {
    prisma.collection.update.mockResolvedValue({ id: 'c1' });
    prisma.collection.findUnique.mockResolvedValue({ id: 'c1', name: 'Updated' });
    prisma.collection.delete.mockResolvedValue({ id: 'c1' });

    await expect(service.update('c1', { name: 'Updated' })).resolves.toEqual({ id: 'c1', name: 'Updated' });
    await expect(service.delete('c1')).resolves.toEqual({ id: 'c1' });
  });

  it('ensureContainerItem updates existing container item and labels container type', async () => {
    prisma.item.findFirst.mockResolvedValue({ id: 'item-0' });
    prisma.collection.findUnique.mockResolvedValue({ name: 'My Set' });
    prisma.item.update.mockResolvedValue({ id: 'item-0' });

    await (service as any).ensureContainerItem('c1', ContainerType.BOX, 'actor-1');

    expect(prisma.item.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'item-0' },
        data: expect.objectContaining({ name: 'Caja' }),
      }),
    );
  });

  it('syncCollectionCatalogImages handles both empty and populated payloads', async () => {
    (hasCatalogImageMutation as jest.Mock).mockReturnValue(true);

    (buildCatalogImagesPayload as jest.Mock).mockReturnValueOnce([]);
    await (service as any).syncCollectionCatalogImages('c1', { catalogImages: [] });
    expect(prisma.collectionImage.deleteMany).toHaveBeenCalledWith({ where: { collectionId: 'c1' } });
    expect(prisma.collection.update).toHaveBeenCalledWith(
      expect.objectContaining({ data: { imageUrl: null, thumbnailUrl: null } }),
    );

    (buildCatalogImagesPayload as jest.Mock).mockReturnValueOnce([
      { url: 'https://img/1.png', thumbnailUrl: 'https://img/t1.png', altText: null, caption: null, sortOrder: 0, isPrimary: true },
    ]);
    await (service as any).syncCollectionCatalogImages('c1', { catalogImages: [{ url: 'https://img/1.png' }] });
    expect(prisma.collectionImage.createMany).toHaveBeenCalledTimes(1);
    expect(prisma.collection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'c1' },
        data: { imageUrl: 'https://img/1.png', thumbnailUrl: 'https://img/t1.png' },
      }),
    );
   });
 });
