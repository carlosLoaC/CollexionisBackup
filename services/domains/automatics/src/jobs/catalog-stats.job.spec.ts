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

    // Tag rarity: 0 global owners → falls back to collection-count ratio.
    prismaMock.collection.count.mockResolvedValueOnce(2).mockResolvedValueOnce(10);
    await (job as any).recalculateTagRarity('tag-1', 0, 0);
    expect(prismaMock.collectionTag.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'tag-1' }, data: expect.objectContaining({ rarityScore: 0.2 }) }),
    );

    // Collection rarity: 0 global owners → falls back to catalog weight.
    prismaMock.item.count.mockResolvedValueOnce(12);
    await (job as any).recalculateCollectionRarity('col-1', 0, 0, 3);
    expect(prismaMock.collection.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'col-1' }, data: expect.objectContaining({ rarityScore: 0.25 }) }),
    );

    // Item rarity: small-sample fallback (collectionOwners < MIN_SAMPLE).
    await (job as any).recalculateItemRarityFromMaps('item-1', 'col-x', 0, 0, 0, 4);
    expect(prismaMock.item.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'item-1' }, data: expect.objectContaining({ rarityScore: 0.25 }) }),
    );

    // Version rarity: small-sample fallback (collection-level denominator).
    await (job as any).recalculateItemVersionRarityFromMaps('ver-1', 'item-a', 0, 0, 0, 5);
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
