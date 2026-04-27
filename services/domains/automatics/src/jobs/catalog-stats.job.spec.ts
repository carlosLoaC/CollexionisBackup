import { Logger } from '@nestjs/common';
import { CatalogStatsJob } from './catalog-stats.job';

describe('CatalogStatsJob', () => {
  const prismaMock: any = {
    item: { findMany: jest.fn(), update: jest.fn(), count: jest.fn() },
    itemVersion: { findMany: jest.fn(), update: jest.fn(), count: jest.fn() },
    collection: { findMany: jest.fn(), update: jest.fn(), count: jest.fn() },
    collectionTag: { findMany: jest.fn(), update: jest.fn() },
    userItem: { count: jest.fn(), groupBy: jest.fn(), aggregate: jest.fn() },
    userItemVersion: { groupBy: jest.fn(), aggregate: jest.fn() },
    userCollection: { aggregate: jest.fn() },
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prismaMock.item.findMany.mockResolvedValue([]);
    prismaMock.itemVersion.findMany.mockResolvedValue([]);
    prismaMock.collection.findMany.mockResolvedValue([]);
    prismaMock.collectionTag.findMany.mockResolvedValue([]);
    prismaMock.userItem.count.mockResolvedValue(0);
    prismaMock.userItem.groupBy.mockResolvedValue([]);
    prismaMock.userItemVersion.groupBy.mockResolvedValue([]);
  });

  it('runs full sweep with empty catalog and returns zero updates', async () => {
    const job = new CatalogStatsJob(prismaMock);

    await expect(job.run()).resolves.toEqual(
      expect.objectContaining({
        itemsUpdated: 0,
        versionsUpdated: 0,
        collectionsUpdated: 0,
        tagsUpdated: 0,
      }),
    );
  });

  it('handles sweep failures by returning safe defaults', async () => {
    const job = new CatalogStatsJob(prismaMock);
    jest.spyOn(job as any, 'runFullPriceSweep').mockRejectedValueOnce(new Error('price-fail'));
    jest.spyOn(job as any, 'runFullRaritySweep').mockRejectedValueOnce(new Error('rarity-fail'));

    await expect(job.run()).resolves.toEqual(
      expect.objectContaining({
        itemsUpdated: 0,
        versionsUpdated: 0,
        collectionsUpdated: 0,
        tagsUpdated: 0,
      }),
    );
  });

  it('covers fallback rarity branches and batch error handling helpers', async () => {
    const job = new CatalogStatsJob(prismaMock);

    prismaMock.collection.count.mockResolvedValueOnce(2).mockResolvedValueOnce(10);
    await (job as any).recalculateTagRarity('tag-1', 0);
    expect(prismaMock.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tag-1' }, data: expect.objectContaining({ rarityScore: 0.2 }) }),
    );

    prismaMock.userItem.count.mockResolvedValueOnce(0);
    prismaMock.item.count.mockResolvedValueOnce(3).mockResolvedValueOnce(12);
    await (job as any).recalculateCollectionRarity('col-1', 5);
    expect(prismaMock.collection.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'col-1' }, data: expect.objectContaining({ rarityScore: 0.25 }) }),
    );

    await (job as any).recalculateItemRarityFromMaps(
      'item-1',
      'col-x',
      new Map<string, number>([['item-1', 0]]),
      new Map<string, number>([['col-x', 0]]),
      new Map<string, number>([['col-x', 4]]),
    );
    expect(prismaMock.item.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'item-1' }, data: expect.objectContaining({ rarityScore: 0.25 }) }),
    );

    await (job as any).recalculateItemVersionRarityFromMaps(
      'ver-1',
      'item-a',
      new Map<string, number>([['ver-1', 0]]),
      new Map<string, number>([['item-a', 0]]),
      new Map<string, number>([['item-a', 5]]),
    );
    expect(prismaMock.itemVersion.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'ver-1' }, data: expect.objectContaining({ rarityScore: 0.2 }) }),
    );

    const warnSpy = jest.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
    await (job as any).processBatch([1, 2], 2, async (item: number) => {
      if (item === 2) throw new Error('batch-fail');
    });
    expect(warnSpy).toHaveBeenCalled();
    warnSpy.mockRestore();
  });
});
