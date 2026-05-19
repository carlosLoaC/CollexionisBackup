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
  // Individual price calculators — event-sourced reconciliation.
  // Reads from completed, dispute-free TradingTransaction rows and rebuilds
  // accumulators (totalTransactionsCount/totalVolumeTraded/marketPrice*) plus
  // the exact median. Mirrors the hot-path math; idempotent.
  // -----------------------------------------------------------------------

  private async reconcileFromTransactions(
    where: { ItemId?: string; ItemVersionId?: string; CollectionId?: string },
  ): Promise<{
    count: number;
    volume: number;
    min: number | null;
    max: number | null;
    median: number | null;
    currency: string | null;
    firstAt: Date | null;
    lastAt: Date | null;
    lastPrice: number | null;
    lastCurrency: string | null;
  }> {
    const rows = await this.prisma.tradingTransaction.findMany({
      where: {
        ...where,
        Status: 'COMPLETED' as any,
        HasUnresolvedDispute: false,
        SettledPrice: { not: null },
        Type: { notIn: ['GIFT'] as any },
      },
      select: { SettledPrice: true, SettledCurrency: true, SettledAt: true, CompletedAt: true },
    });
    if (rows.length === 0) {
      return {
        count: 0, volume: 0, min: null, max: null, median: null, currency: null,
        firstAt: null, lastAt: null, lastPrice: null, lastCurrency: null,
      };
    }
    let volume = 0;
    let min: number | null = null;
    let max: number | null = null;
    let firstAt: Date | null = null;
    let lastAt: Date | null = null;
    let lastPrice: number | null = null;
    let lastCurrency: string | null = null;
    const prices: number[] = [];
    const currencyTally = new Map<string, number>();
    for (const r of rows as any[]) {
      const price = Number(r.SettledPrice);
      if (!Number.isFinite(price) || price <= 0) continue;
      volume += price;
      prices.push(price);
      min = min == null ? price : Math.min(min, price);
      max = max == null ? price : Math.max(max, price);
      const at: Date | null = r.SettledAt || r.CompletedAt || null;
      if (at) {
        if (!firstAt || at.getTime() < firstAt.getTime()) firstAt = at;
        if (!lastAt || at.getTime() > lastAt.getTime()) {
          lastAt = at;
          lastPrice = price;
          lastCurrency = r.SettledCurrency || null;
        }
      }
      const c = String(r.SettledCurrency || '').toUpperCase();
      if (c) currencyTally.set(c, (currencyTally.get(c) || 0) + 1);
    }
    let dominant: string | null = null;
    let dominantCount = 0;
    for (const [c, n] of currencyTally) {
      if (n > dominantCount) { dominant = c; dominantCount = n; }
    }
    prices.sort((a, b) => a - b);
    let median: number | null = null;
    if (prices.length === 1) median = prices[0];
    else if (prices.length > 1) {
      const mid = Math.floor(prices.length / 2);
      median = prices.length % 2 === 0 ? (prices[mid - 1] + prices[mid]) / 2 : prices[mid];
    }
    return {
      count: prices.length,
      volume: Number(volume.toFixed(2)),
      min: min != null ? Number(min.toFixed(2)) : null,
      max: max != null ? Number(max.toFixed(2)) : null,
      median: median != null ? Number(median.toFixed(2)) : null,
      currency: dominant,
      firstAt, lastAt,
      lastPrice: lastPrice != null ? Number(lastPrice.toFixed(2)) : null,
      lastCurrency,
    };
  }

  private buildStatsPatch(s: Awaited<ReturnType<CatalogStatsJob['reconcileFromTransactions']>>): any {
    const avg = s.count > 0 ? Number((s.volume / s.count).toFixed(2)) : null;
    return {
      marketPriceMin: s.min as any,
      marketPriceMax: s.max as any,
      marketPriceAvg: avg as any,
      marketPriceMedian: s.median as any,
      marketPriceCount: s.count,
      marketPriceCurrency: s.currency,
      totalTransactionsCount: s.count,
      totalVolumeTraded: s.volume as any,
      firstTransactionAt: s.firstAt,
      lastTransactionAt: s.lastAt,
      lastTransactionPrice: s.lastPrice as any,
      lastTransactionCurrency: s.lastCurrency,
      marketStatsUpdatedAt: new Date(),
    };
  }

  private async recalculateItemPrices(itemId: string): Promise<void> {
    const stats = await this.reconcileFromTransactions({ ItemId: itemId });
    await this.prisma.item.update({ where: { id: itemId }, data: this.buildStatsPatch(stats) });
  }

  private async recalculateItemVersionPrices(itemVersionId: string): Promise<void> {
    const stats = await this.reconcileFromTransactions({ ItemVersionId: itemVersionId });
    await this.prisma.itemVersion.update({ where: { id: itemVersionId }, data: this.buildStatsPatch(stats) });
  }

  private async recalculateCollectionPrices(collectionId: string): Promise<void> {
    const stats = await this.reconcileFromTransactions({ CollectionId: collectionId });
    await this.prisma.collection.update({ where: { id: collectionId }, data: this.buildStatsPatch(stats) });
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
