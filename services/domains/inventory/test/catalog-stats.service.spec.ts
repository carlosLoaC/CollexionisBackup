import { CatalogStatsService } from '../src/catalog-stats.service';

describe('CatalogStatsService', () => {
  let service: CatalogStatsService;

  const prismaMock: any = {
    item: {
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    itemVersion: {
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    collection: {
      findUnique: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
    },
    collectionTag: {
      count: jest.fn(),
      update: jest.fn(),
    },
    userItem: {
      aggregate: jest.fn(),
      count: jest.fn(),
      findMany: jest.fn(),
    },
    userItemVersion: {
      aggregate: jest.fn(),
      count: jest.fn(),
    },
    userCollection: {
      aggregate: jest.fn(),
      findMany: jest.fn().mockResolvedValue([]),
      findFirst: jest.fn().mockResolvedValue(null),
      update: jest.fn(),
    },
    $queryRawUnsafe: jest.fn().mockResolvedValue([{ n: BigInt(0) }]),
  };

  beforeEach(() => {
    service = new CatalogStatsService(prismaMock);
    jest.clearAllMocks();
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ n: BigInt(0) }]);
  });

  // -------------------------------------------------------------------------
  // Orchestrators
  // -------------------------------------------------------------------------

  it('recalculateOnItemEntry exits when item is missing', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce(null);
    await service.recalculateOnItemEntry('item-1');
    expect(prismaMock.item.update).not.toHaveBeenCalled();
  });

  it('recalculateOnItemEntry recalculates item, collection and tag rarities', async () => {
    prismaMock.item.findUnique
      .mockResolvedValueOnce({ id: 'item-1', collectionId: 'col-1' })
      .mockResolvedValueOnce({
        totalOwners: 3,
        totalCopiesReported: 5,
        collection: { totalOwners: 10 },
      });
    prismaMock.collection.findUnique
      .mockResolvedValueOnce({ totalOwners: 10 })
      .mockResolvedValueOnce({ collectionTagId: 'tag-1' });
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ n: BigInt(20) }]);

    prismaMock.item.update.mockResolvedValue({});
    prismaMock.collection.update.mockResolvedValue({});
    prismaMock.collectionTag.update.mockResolvedValue({});

    await service.recalculateOnItemEntry('item-1');

    expect(prismaMock.item.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'item-1' } }),
    );
    expect(prismaMock.collection.update).toHaveBeenCalled();
    expect(prismaMock.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tag-1' } }),
    );
  });

  it('recalculateOnItemVersionEntry handles missing version', async () => {
    prismaMock.itemVersion.findUnique.mockResolvedValueOnce(null);
    await service.recalculateOnItemVersionEntry('ver-1');
    expect(prismaMock.itemVersion.update).not.toHaveBeenCalled();
  });

  it('recalculateOnItemVersionEntry recalculates version then parent item chain', async () => {
    prismaMock.itemVersion.findUnique
      .mockResolvedValueOnce({ id: 'ver-1', itemId: 'item-1' })
      .mockResolvedValueOnce({
        totalOwners: 2,
        item: { collection: { totalOwners: 10 } },
      });
    prismaMock.userItemVersion.count.mockResolvedValueOnce(3);
    prismaMock.itemVersion.update.mockResolvedValue({});

    prismaMock.item.findUnique
      .mockResolvedValueOnce({ id: 'item-1', collectionId: 'col-1' })
      .mockResolvedValueOnce({
        totalOwners: 3,
        totalCopiesReported: 5,
        collection: { totalOwners: 10 },
      });
    prismaMock.collection.findUnique
      .mockResolvedValueOnce({ totalOwners: 10 })
      .mockResolvedValueOnce({ collectionTagId: null });
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ n: BigInt(20) }]);
    prismaMock.item.update.mockResolvedValue({});
    prismaMock.collection.update.mockResolvedValue({});

    await service.recalculateOnItemVersionEntry('ver-1');

    expect(prismaMock.itemVersion.update).toHaveBeenCalled();
    expect(prismaMock.item.update).toHaveBeenCalled();
  });

  it('recalculateOnCollectionEntry recalculates collection and optionally tag', async () => {
    prismaMock.collection.findUnique
      .mockResolvedValueOnce({ totalOwners: 5 })
      .mockResolvedValueOnce({ collectionTagId: 'tag-2' });
    prismaMock.$queryRawUnsafe.mockResolvedValue([{ n: BigInt(20) }]);
    prismaMock.collection.update.mockResolvedValue({});
    prismaMock.collectionTag.update.mockResolvedValue({});

    await service.recalculateOnCollectionEntry('col-1');

    expect(prismaMock.collection.update).toHaveBeenCalled();
    expect(prismaMock.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tag-2' } }),
    );
  });

  // -------------------------------------------------------------------------
  // Price aggregation
  // -------------------------------------------------------------------------

  it('recalculateItemPrices writes aggregated market values', async () => {
    prismaMock.userItem.aggregate.mockResolvedValueOnce({
      _min: { CurrentEstimatedValue: 7 },
      _max: { CurrentEstimatedValue: 19 },
      _avg: { CurrentEstimatedValue: 11 },
      _count: { CurrentEstimatedValue: 3 },
    });

    await service.recalculateItemPrices('item-9');

    expect(prismaMock.item.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'item-9' } }),
    );
  });

  // -------------------------------------------------------------------------
  // Rarity edge cases
  // -------------------------------------------------------------------------

  it('recalculateItemRarity flags high abundance (many copies per owner) as not rare', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce({
      totalOwners: 1,
      totalCopiesReported: 9,
      collection: { totalOwners: 2 },
    });
    prismaMock.item.count.mockResolvedValueOnce(100);
    prismaMock.item.update.mockResolvedValue({});

    await service.recalculateItemRarity('item-x', 'col-x');

    expect(prismaMock.item.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ rarity: 'COMMON' }),
      }),
    );
  });

  it('recalculateCollectionRarity uses catalog fallback when global owners are below threshold', async () => {
    prismaMock.collection.findUnique.mockResolvedValueOnce({ totalOwners: 0 });
    prismaMock.$queryRawUnsafe.mockResolvedValueOnce([{ n: BigInt(2) }]);
    prismaMock.item.count.mockResolvedValueOnce(8).mockResolvedValueOnce(40);
    prismaMock.collection.update.mockResolvedValue({});

    await service.recalculateCollectionRarity('col-9');

    expect(prismaMock.collection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ rarityScore: 0.2 }),
      }),
    );
  });

  it('recalculateTagRarity uses collection fallback when global owners are below threshold', async () => {
    prismaMock.$queryRawUnsafe
      .mockResolvedValueOnce([{ n: BigInt(0) }])
      .mockResolvedValueOnce([{ n: BigInt(0) }]);
    prismaMock.collection.count.mockResolvedValueOnce(2).mockResolvedValueOnce(8);
    prismaMock.collectionTag.update.mockResolvedValue({});

    await service.recalculateTagRarity('tag-9');

    expect(prismaMock.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tag-9' },
        data: expect.objectContaining({ rarityScore: 0.25 }),
      }),
    );
  });
});
