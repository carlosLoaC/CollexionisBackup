import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

/**
 * Rarity probability thresholds (collectibles industry standard).
 * Score is the probability [0, 1] of encountering the entity in
 * any random inventory entry on the platform.
 */
const RARITY_THRESHOLDS: Array<{ threshold: number; value: string }> = [
  { threshold: 0.001,    value: 'MYTHIC' },
  { threshold: 0.01,     value: 'LEGENDARY' },
  { threshold: 0.05,     value: 'EPIC' },
  { threshold: 0.15,     value: 'RARE' },
  { threshold: 0.35,     value: 'UNCOMMON' },
  { threshold: Infinity, value: 'COMMON' },
];

function probabilityToRarity(score: number): string {
  for (const tier of RARITY_THRESHOLDS) {
    if (score < tier.threshold) return tier.value;
  }
  return 'COMMON';
}

export interface CatalogStatsResult {
  itemsUpdated: number;
  versionsUpdated: number;
  collectionsUpdated: number;
  tagsUpdated: number;
  durationMs: number;
}

@Injectable()
export class CatalogStatsJob {
  private readonly logger = new Logger(CatalogStatsJob.name);

  constructor(private readonly prisma: PrismaService) {}

  async run(): Promise<CatalogStatsResult> {
    const start = Date.now();
    this.logger.log('CatalogStatsJob: starting full catalog stats sweep');

    const [priceResult, rarityResult] = await Promise.all([
      this.runFullPriceSweep().catch((err) => {
        this.logger.error('Price sweep failed', err);
        return { itemsUpdated: 0, versionsUpdated: 0, collectionsUpdated: 0 };
      }),
      this.runFullRaritySweep().catch((err) => {
        this.logger.error('Rarity sweep failed', err);
        return { itemsUpdated: 0, versionsUpdated: 0, collectionsUpdated: 0, tagsUpdated: 0 };
      }),
    ]);

    const result: CatalogStatsResult = {
      itemsUpdated: Math.max(priceResult.itemsUpdated, rarityResult.itemsUpdated),
      versionsUpdated: Math.max(priceResult.versionsUpdated, rarityResult.versionsUpdated),
      collectionsUpdated: Math.max(priceResult.collectionsUpdated, rarityResult.collectionsUpdated),
      tagsUpdated: rarityResult.tagsUpdated,
      durationMs: Date.now() - start,
    };

    this.logger.log(`CatalogStatsJob: completed in ${result.durationMs}ms`, result);
    return result;
  }

  // -----------------------------------------------------------------------
  // Full price sweep
  // -----------------------------------------------------------------------

  async runFullPriceSweep(): Promise<{ itemsUpdated: number; versionsUpdated: number; collectionsUpdated: number }> {
    const [items, versions, collections] = await Promise.all([
      this.prisma.item.findMany({ select: { id: true } }),
      this.prisma.itemVersion.findMany({ select: { id: true } }),
      this.prisma.collection.findMany({ select: { id: true } }),
    ]);

    // Process in parallel batches of 50 to avoid DB connection saturation
    await this.processBatch(items.map((i) => i.id), 50, (id) => this.recalculateItemPrices(id));
    await this.processBatch(versions.map((v) => v.id), 50, (id) => this.recalculateItemVersionPrices(id));
    await this.processBatch(collections.map((c) => c.id), 50, (id) => this.recalculateCollectionPrices(id));

    return {
      itemsUpdated: items.length,
      versionsUpdated: versions.length,
      collectionsUpdated: collections.length,
    };
  }

  // -----------------------------------------------------------------------
  // Full rarity sweep
  // -----------------------------------------------------------------------

  async runFullRaritySweep(): Promise<{ itemsUpdated: number; versionsUpdated: number; collectionsUpdated: number; tagsUpdated: number }> {
    const globalTotal = await this.prisma.userItem.count();

    // 1. Tags
    const tags = await this.prisma.collectionTag.findMany({ select: { id: true } });
    await this.processBatch(tags.map((t) => t.id), 50, (id) => this.recalculateTagRarity(id, globalTotal));

    // 2. Collections (needs globalTotal)
    const collections = await this.prisma.collection.findMany({ select: { id: true } });
    await this.processBatch(collections.map((c) => c.id), 50, (id) => this.recalculateCollectionRarity(id, globalTotal));

    // 3. Items (needs per-collection totals — group by collectionId)
    const items = await this.prisma.item.findMany({
      select: { id: true, collectionId: true },
    });
    // Pre-compute per-collection UserItem counts in one query
    const collectionOwnershipGroups = await this.prisma.userItem.groupBy({
      by: ['ItemId'],
      _count: { Id: true },
    });
    const itemOwnershipMap = new Map<string, number>(
      collectionOwnershipGroups.map((g) => [g.ItemId, g._count.Id]),
    );
    const collectionTotalMap = new Map<string, number>();
    for (const item of items) {
      const owned = itemOwnershipMap.get(item.id) ?? 0;
      collectionTotalMap.set(item.collectionId, (collectionTotalMap.get(item.collectionId) ?? 0) + owned);
    }
    const collectionItemCountMap = new Map<string, number>();
    for (const item of items) {
      collectionItemCountMap.set(item.collectionId, (collectionItemCountMap.get(item.collectionId) ?? 0) + 1);
    }

    await this.processBatch(items, 50, (item) =>
      this.recalculateItemRarityFromMaps(item.id, item.collectionId, itemOwnershipMap, collectionTotalMap, collectionItemCountMap),
    );

    // 4. ItemVersions (needs per-item totals)
    const versions = await this.prisma.itemVersion.findMany({
      select: { id: true, itemId: true },
    });
    const versionOwnershipGroups = await this.prisma.userItemVersion.groupBy({
      by: ['ItemVersionId'],
      _count: { Id: true },
    });
    const versionOwnershipMap = new Map<string, number>(
      versionOwnershipGroups.map((g) => [g.ItemVersionId, g._count.Id]),
    );
    const itemVersionTotalMap = new Map<string, number>();
    for (const ver of versions) {
      const owned = versionOwnershipMap.get(ver.id) ?? 0;
      itemVersionTotalMap.set(ver.itemId, (itemVersionTotalMap.get(ver.itemId) ?? 0) + owned);
    }
    const itemVersionCountMap = new Map<string, number>();
    for (const ver of versions) {
      itemVersionCountMap.set(ver.itemId, (itemVersionCountMap.get(ver.itemId) ?? 0) + 1);
    }

    await this.processBatch(versions, 50, (ver) =>
      this.recalculateItemVersionRarityFromMaps(ver.id, ver.itemId, versionOwnershipMap, itemVersionTotalMap, itemVersionCountMap),
    );

    return {
      itemsUpdated: items.length,
      versionsUpdated: versions.length,
      collectionsUpdated: collections.length,
      tagsUpdated: tags.length,
    };
  }

  // -----------------------------------------------------------------------
  // Individual price calculators
  // -----------------------------------------------------------------------

  private async recalculateItemPrices(itemId: string): Promise<void> {
    const agg = await this.prisma.userItem.aggregate({
      where: { ItemId: itemId, CurrentEstimatedValue: { not: null } },
      _min: { CurrentEstimatedValue: true },
      _max: { CurrentEstimatedValue: true },
      _avg: { CurrentEstimatedValue: true },
      _count: { CurrentEstimatedValue: true },
    });
    await this.prisma.item.update({
      where: { id: itemId },
      data: {
        marketPriceMin: agg._min.CurrentEstimatedValue,
        marketPriceMax: agg._max.CurrentEstimatedValue,
        marketPriceAvg: agg._avg.CurrentEstimatedValue,
        marketPriceCount: agg._count.CurrentEstimatedValue,
      },
    });
  }

  private async recalculateItemVersionPrices(itemVersionId: string): Promise<void> {
    const agg = await this.prisma.userItemVersion.aggregate({
      where: { ItemVersionId: itemVersionId, CurrentEstimatedValue: { not: null } },
      _min: { CurrentEstimatedValue: true },
      _max: { CurrentEstimatedValue: true },
      _avg: { CurrentEstimatedValue: true },
      _count: { CurrentEstimatedValue: true },
    });
    await this.prisma.itemVersion.update({
      where: { id: itemVersionId },
      data: {
        marketPriceMin: agg._min.CurrentEstimatedValue,
        marketPriceMax: agg._max.CurrentEstimatedValue,
        marketPriceAvg: agg._avg.CurrentEstimatedValue,
        marketPriceCount: agg._count.CurrentEstimatedValue,
      },
    });
  }

  private async recalculateCollectionPrices(collectionId: string): Promise<void> {
    const agg = await this.prisma.userCollection.aggregate({
      where: { CollectionId: collectionId, CurrentEstimatedValue: { not: null } },
      _min: { CurrentEstimatedValue: true },
      _max: { CurrentEstimatedValue: true },
      _avg: { CurrentEstimatedValue: true },
      _count: { CurrentEstimatedValue: true },
    });
    await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        marketPriceMin: agg._min.CurrentEstimatedValue,
        marketPriceMax: agg._max.CurrentEstimatedValue,
        marketPriceAvg: agg._avg.CurrentEstimatedValue,
        marketPriceCount: agg._count.CurrentEstimatedValue,
      },
    });
  }

  // -----------------------------------------------------------------------
  // Individual rarity calculators (optimised: accept pre-computed maps)
  // -----------------------------------------------------------------------

  private async recalculateTagRarity(tagId: string, globalTotal: number): Promise<void> {
    const tagTotal = await this.prisma.userItem.count({
      where: { item: { collection: { collectionTagId: tagId } } },
    });

    let score: number;
    if (globalTotal > 0) {
      score = tagTotal / globalTotal;
    } else {
      const [tagCols, allCols] = await Promise.all([
        this.prisma.collection.count({ where: { collectionTagId: tagId } }),
        this.prisma.collection.count(),
      ]);
      score = allCols > 0 ? tagCols / allCols : 1;
    }

    await this.prisma.collectionTag.update({
      where: { id: tagId },
      data: { rarityScore: score, rarity: probabilityToRarity(score) as any },
    });
  }

  private async recalculateCollectionRarity(collectionId: string, globalTotal: number): Promise<void> {
    const collectionTotal = await this.prisma.userItem.count({ where: { item: { collectionId } } });

    let score: number;
    if (globalTotal > 0) {
      score = collectionTotal / globalTotal;
      if (score === 0) {
        // No owned items yet — use catalog item count as fallback weight
        const [colItems, allItems] = await Promise.all([
          this.prisma.item.count({ where: { collectionId } }),
          this.prisma.item.count(),
        ]);
        score = allItems > 0 ? colItems / allItems : 0.01;
      }
    } else {
      const [colItems, allItems] = await Promise.all([
        this.prisma.item.count({ where: { collectionId } }),
        this.prisma.item.count(),
      ]);
      score = allItems > 0 ? colItems / allItems : 1;
    }

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: { rarityScore: score, rarity: probabilityToRarity(score) as any },
    });
  }

  private async recalculateItemRarityFromMaps(
    itemId: string,
    collectionId: string,
    itemOwnershipMap: Map<string, number>,
    collectionTotalMap: Map<string, number>,
    collectionItemCountMap: Map<string, number>,
  ): Promise<void> {
    const itemCount = itemOwnershipMap.get(itemId) ?? 0;
    const collectionTotal = collectionTotalMap.get(collectionId) ?? 0;
    const collectionItemCount = collectionItemCountMap.get(collectionId) ?? 1;

    const score = collectionTotal > 0
      ? itemCount / collectionTotal
      : 1 / collectionItemCount;

    await this.prisma.item.update({
      where: { id: itemId },
      data: { rarityScore: score, rarity: probabilityToRarity(score) as any },
    });
  }

  private async recalculateItemVersionRarityFromMaps(
    versionId: string,
    itemId: string,
    versionOwnershipMap: Map<string, number>,
    itemVersionTotalMap: Map<string, number>,
    itemVersionCountMap: Map<string, number>,
  ): Promise<void> {
    const versionCount = versionOwnershipMap.get(versionId) ?? 0;
    const itemVersionTotal = itemVersionTotalMap.get(itemId) ?? 0;
    const itemVersionCount = itemVersionCountMap.get(itemId) ?? 1;

    const score = itemVersionTotal > 0
      ? versionCount / itemVersionTotal
      : 1 / itemVersionCount;

    await this.prisma.itemVersion.update({
      where: { id: versionId },
      data: { rarityScore: score, rarity: probabilityToRarity(score) as any },
    });
  }

  // -----------------------------------------------------------------------
  // Utility: batch processing to avoid overwhelming the DB
  // -----------------------------------------------------------------------

  private async processBatch<T>(
    items: T[],
    batchSize: number,
    fn: (item: T) => Promise<void>,
  ): Promise<void> {
    for (let i = 0; i < items.length; i += batchSize) {
      const batch = items.slice(i, i + batchSize);
      await Promise.all(batch.map((item) => fn(item).catch((err) => {
        this.logger.warn(`Batch item failed: ${String(err)}`);
      })));
    }
  }
}
