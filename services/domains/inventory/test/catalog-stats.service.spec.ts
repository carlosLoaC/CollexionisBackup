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
    },
    userItemVersion: {
      aggregate: jest.fn(),
      count: jest.fn(),
    },
    userCollection: {
      aggregate: jest.fn(),
    },
  };

  beforeEach(() => {
    service = new CatalogStatsService(prismaMock);
    jest.clearAllMocks();
  });

  it('recalculateOnItemEntry exits when item is missing', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce(null);

    await service.recalculateOnItemEntry('item-1');

    expect(prismaMock.item.update).not.toHaveBeenCalled();
  });

  it('recalculateOnItemEntry recalculates item, collection and tag stats', async () => {
    prismaMock.item.findUnique.mockResolvedValueOnce({ id: 'item-1', collectionId: 'col-1' });
    prismaMock.collection.findUnique.mockResolvedValueOnce({ collectionTagId: 'tag-1' });

    prismaMock.userItem.aggregate.mockResolvedValue({
      _min: { CurrentEstimatedValue: 10 },
      _max: { CurrentEstimatedValue: 20 },
      _avg: { CurrentEstimatedValue: 15 },
      _count: { CurrentEstimatedValue: 2 },
    });
    prismaMock.userItem.count
      .mockResolvedValueOnce(5)
      .mockResolvedValueOnce(20)
      .mockResolvedValueOnce(10)
      .mockResolvedValueOnce(100);
    prismaMock.item.count.mockResolvedValueOnce(100);
    prismaMock.collection.count.mockResolvedValueOnce(4).mockResolvedValueOnce(20);
    prismaMock.item.update.mockResolvedValue({});
    prismaMock.collection.update.mockResolvedValue({});
    prismaMock.collectionTag.update.mockResolvedValue({});

    await service.recalculateOnItemEntry('item-1');

    expect(prismaMock.item.update).toHaveBeenCalled();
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
    prismaMock.itemVersion.findUnique.mockResolvedValueOnce({ id: 'ver-1', itemId: 'item-1' });
    prismaMock.item.findUnique.mockResolvedValueOnce({ id: 'item-1', collectionId: 'col-1' });
    prismaMock.collection.findUnique.mockResolvedValueOnce({ collectionTagId: null });

    prismaMock.userItemVersion.aggregate.mockResolvedValue({
      _min: { CurrentEstimatedValue: 100 },
      _max: { CurrentEstimatedValue: 300 },
      _avg: { CurrentEstimatedValue: 200 },
      _count: { CurrentEstimatedValue: 3 },
    });
    prismaMock.userItemVersion.count.mockResolvedValueOnce(2).mockResolvedValueOnce(10);
    prismaMock.itemVersion.count.mockResolvedValueOnce(4);

    prismaMock.userItem.aggregate.mockResolvedValue({
      _min: { CurrentEstimatedValue: 10 },
      _max: { CurrentEstimatedValue: 20 },
      _avg: { CurrentEstimatedValue: 15 },
      _count: { CurrentEstimatedValue: 2 },
    });
    prismaMock.userItem.count.mockResolvedValueOnce(5).mockResolvedValueOnce(20).mockResolvedValueOnce(10).mockResolvedValueOnce(100);
    prismaMock.item.count.mockResolvedValueOnce(50).mockResolvedValueOnce(100);

    await service.recalculateOnItemVersionEntry('ver-1');

    expect(prismaMock.itemVersion.update).toHaveBeenCalled();
    expect(prismaMock.item.update).toHaveBeenCalled();
  });

  it('recalculateOnCollectionEntry recalculates collection and optionally tag', async () => {
    prismaMock.userCollection.aggregate.mockResolvedValue({
      _min: { CurrentEstimatedValue: 1 },
      _max: { CurrentEstimatedValue: 9 },
      _avg: { CurrentEstimatedValue: 5 },
      _count: { CurrentEstimatedValue: 4 },
    });
    prismaMock.userItem.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    prismaMock.item.count.mockResolvedValueOnce(5).mockResolvedValueOnce(50).mockResolvedValueOnce(5).mockResolvedValueOnce(50);
    prismaMock.collection.findUnique.mockResolvedValueOnce({ collectionTagId: 'tag-2' });
    prismaMock.collection.count.mockResolvedValueOnce(1).mockResolvedValueOnce(10);

    await service.recalculateOnCollectionEntry('col-1');

    expect(prismaMock.collection.update).toHaveBeenCalled();
    expect(prismaMock.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tag-2' } }),
    );
  });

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

  it('recalculateCollectionRarity uses fallback when there is no global inventory', async () => {
    prismaMock.userItem.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    prismaMock.item.count.mockResolvedValueOnce(8).mockResolvedValueOnce(40);

    await service.recalculateCollectionRarity('col-9');

    expect(prismaMock.collection.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({ rarityScore: 0.2 }),
      }),
    );
  });

  it('recalculateTagRarity uses collection fallback when there is no global inventory', async () => {
    prismaMock.userItem.count.mockResolvedValueOnce(0).mockResolvedValueOnce(0);
    prismaMock.collection.count.mockResolvedValueOnce(2).mockResolvedValueOnce(8);

    await service.recalculateTagRarity('tag-9');

    expect(prismaMock.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'tag-9' },
        data: expect.objectContaining({ rarityScore: 0.25 }),
      }),
    );
  });
});
