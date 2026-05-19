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

/** See CatalogStatsService for rationale. */
const MIN_SAMPLE_COLLECTORS = 5;

function probabilityToRarity(score: number): string {
  for (const tier of RARITY_THRESHOLDS) {
    if (score < tier.threshold) return tier.value;
  }
  return 'COMMON';
}

/** Duplicate abundance ⇒ not rare. See CatalogStatsService for rationale. */
function abundanceFloor(avgCopiesPerOwner: number): number {
  if (avgCopiesPerOwner >= 5) return 0.5;
  if (avgCopiesPerOwner >= 3) return 0.35;
  if (avgCopiesPerOwner >= 2) return 0.15;
  return 0;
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
    // ── Single scan: pull every ownership pair once and derive all
    // distinct-owner maps in memory. Cheaper than firing N groupBy queries
    // per entity. Mirrors the schema-trigger semantics:
    //   Item.totalOwners       = distinct UserId in UserItem
    //   ItemVersion.totalOwners = distinct UserId in UserItemVersion
    //   Collection.totalOwners = UNION of users across both tables
    const allOwnerRows = await this.prisma.userItem.findMany({
      select: { UserId: true, ItemId: true },
    });
    const allVersionOwnerRows = await this.prisma.userItemVersion.findMany({
      select: { UserId: true, ItemVersionId: true },
    });

    const itemOwnersMap = new Map<string, Set<string>>();
    const itemCopiesMap = new Map<string, number>();
    for (const row of allOwnerRows) {
      if (!itemOwnersMap.has(row.ItemId)) itemOwnersMap.set(row.ItemId, new Set());
      itemOwnersMap.get(row.ItemId)!.add(row.UserId);
      itemCopiesMap.set(row.ItemId, (itemCopiesMap.get(row.ItemId) ?? 0) + 1);
    }

    const versionOwnersMap = new Map<string, Set<string>>();
    const versionCopiesMap = new Map<string, number>();
    for (const row of allVersionOwnerRows) {
      if (!versionOwnersMap.has(row.ItemVersionId)) versionOwnersMap.set(row.ItemVersionId, new Set());
      versionOwnersMap.get(row.ItemVersionId)!.add(row.UserId);
      versionCopiesMap.set(row.ItemVersionId, (versionCopiesMap.get(row.ItemVersionId) ?? 0) + 1);
    }

    // Global owners = UNION across both ownership tables.
    const globalUsers = new Set<string>();
    for (const r of allOwnerRows) globalUsers.add(r.UserId);
    for (const r of allVersionOwnerRows) globalUsers.add(r.UserId);

    // 1. Fetch catalog topology once.
    const [tags, collections, items, versions] = await Promise.all([
      this.prisma.collectionTag.findMany({ select: { id: true } }),
      this.prisma.collection.findMany({ select: { id: true, collectionTagId: true } }),
      this.prisma.item.findMany({ select: { id: true, collectionId: true } }),
      this.prisma.itemVersion.findMany({ select: { id: true, itemId: true } }),
    ]);

    const itemToCollection = new Map<string, string>(items.map((i) => [i.id, i.collectionId]));
    const versionToItem = new Map<string, string>(versions.map((v) => [v.id, v.itemId]));

    // collectionId -> Set<userId> (UNION across both ownership tables).
    const collectionOwnersMap = new Map<string, Set<string>>();
    for (const row of allOwnerRows) {
      const cid = itemToCollection.get(row.ItemId);
      if (!cid) continue;
      if (!collectionOwnersMap.has(cid)) collectionOwnersMap.set(cid, new Set());
      collectionOwnersMap.get(cid)!.add(row.UserId);
    }
    for (const row of allVersionOwnerRows) {
      const iid = versionToItem.get(row.ItemVersionId);
      if (!iid) continue;
      const cid = itemToCollection.get(iid);
      if (!cid) continue;
      if (!collectionOwnersMap.has(cid)) collectionOwnersMap.set(cid, new Set());
      collectionOwnersMap.get(cid)!.add(row.UserId);
    }

    // tagId -> Set<userId> (same UNION semantics, projected up to tag level).
    const collectionToTag = new Map<string, string | null>(collections.map((c) => [c.id, c.collectionTagId ?? null]));
    const tagOwnersMap = new Map<string, Set<string>>();
    for (const [cid, owners] of collectionOwnersMap) {
      const tid = collectionToTag.get(cid);
      if (!tid) continue;
      if (!tagOwnersMap.has(tid)) tagOwnersMap.set(tid, new Set());
      const dest = tagOwnersMap.get(tid)!;
      for (const u of owners) dest.add(u);
    }

    // collectionId -> #items, itemId -> #versions (for small-sample fallback).
    const collectionItemCountMap = new Map<string, number>();
    for (const item of items) {
      collectionItemCountMap.set(item.collectionId, (collectionItemCountMap.get(item.collectionId) ?? 0) + 1);
    }
    const itemVersionCountMap = new Map<string, number>();
    for (const ver of versions) {
      itemVersionCountMap.set(ver.itemId, (itemVersionCountMap.get(ver.itemId) ?? 0) + 1);
    }

    // ── Backfill the denormalized owner counters so the trigger-maintained
    // columns reflect reality after a sweep. Idempotent.
    await this.processBatch(items, 100, (item) =>
      this.prisma.item.update({
        where: { id: item.id },
        data: { totalOwners: itemOwnersMap.get(item.id)?.size ?? 0 },
      }).then(() => undefined),
    );
    await this.processBatch(versions, 100, (ver) =>
      this.prisma.itemVersion.update({
        where: { id: ver.id },
        data: { totalOwners: versionOwnersMap.get(ver.id)?.size ?? 0 },
      }).then(() => undefined),
    );
    await this.processBatch(collections, 100, (col) =>
      this.prisma.collection.update({
        where: { id: col.id },
        data: { totalOwners: collectionOwnersMap.get(col.id)?.size ?? 0 },
      }).then(() => undefined),
    );

    // 2. Tags
    await this.processBatch(tags.map((t) => t.id), 50, (id) =>
      this.recalculateTagRarity(id, tagOwnersMap.get(id)?.size ?? 0, globalUsers.size),
    );

    // 3. Collections
    await this.processBatch(collections.map((c) => c.id), 50, (id) =>
      this.recalculateCollectionRarity(id, collectionOwnersMap.get(id)?.size ?? 0, globalUsers.size, collectionItemCountMap.get(id) ?? 0),
    );

    // 4. Items
    await this.processBatch(items, 50, (item) =>
      this.recalculateItemRarityFromMaps(
        item.id,
        item.collectionId,
        itemOwnersMap.get(item.id)?.size ?? 0,
        collectionOwnersMap.get(item.collectionId)?.size ?? 0,
        itemCopiesMap.get(item.id) ?? 0,
        collectionItemCountMap.get(item.collectionId) ?? 1,
      ),
    );

    // 5. ItemVersions — denominator is the collection-wide owner population
    // (unified across both ownership tables) so base + variant rarity live in
    // the same probability space.
    await this.processBatch(versions, 50, (ver) => {
      const collectionId = itemToCollection.get(ver.itemId);
      const collectionOwners = collectionId ? collectionOwnersMap.get(collectionId)?.size ?? 0 : 0;
      return this.recalculateItemVersionRarityFromMaps(
        ver.id,
        ver.itemId,
        versionOwnersMap.get(ver.id)?.size ?? 0,
        collectionOwners,
        versionCopiesMap.get(ver.id) ?? 0,
        itemVersionCountMap.get(ver.itemId) ?? 1,
      );
    });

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

  private async recalculateTagRarity(tagId: string, tagOwners: number, globalOwners: number): Promise<void> {
    let score: number;
    if (globalOwners >= MIN_SAMPLE_COLLECTORS) {
      score = globalOwners > 0 ? tagOwners / globalOwners : 0;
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

  private async recalculateCollectionRarity(
    collectionId: string,
    collectionOwners: number,
    globalOwners: number,
    catalogItemCount: number,
  ): Promise<void> {
    let score: number;
    if (globalOwners >= MIN_SAMPLE_COLLECTORS) {
      score = globalOwners > 0 ? collectionOwners / globalOwners : 0;
      if (score === 0) {
        // No empirical collectors yet — fall back to catalog weight.
        const allItems = await this.prisma.item.count();
        score = allItems > 0 ? catalogItemCount / allItems : 0.01;
      }
    } else {
      const allItems = await this.prisma.item.count();
      score = allItems > 0 ? catalogItemCount / allItems : 1;
    }

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: { rarityScore: score, rarity: probabilityToRarity(score) as any },
    });
  }

  private async recalculateItemRarityFromMaps(
    itemId: string,
    _collectionId: string,
    distinctItemOwners: number,
    distinctCollectionOwners: number,
    itemCopies: number,
    collectionItemCount: number,
  ): Promise<void> {
    const avgCopiesPerOwner = distinctItemOwners > 0 ? itemCopies / distinctItemOwners : 0;
    const floor = abundanceFloor(avgCopiesPerOwner);

    let score: number;
    if (distinctCollectionOwners >= MIN_SAMPLE_COLLECTORS) {
      score = distinctCollectionOwners > 0 ? distinctItemOwners / distinctCollectionOwners : 0;
    } else {
      score = collectionItemCount > 0 ? 1 / collectionItemCount : 1;
    }
    score = Math.max(score, floor);

    await this.prisma.item.update({
      where: { id: itemId },
      data: { rarityScore: score, rarity: probabilityToRarity(score) as any },
    });
  }

  private async recalculateItemVersionRarityFromMaps(
    versionId: string,
    _itemId: string,
    distinctVersionOwners: number,
    distinctParentItemOwners: number,
    versionCopies: number,
    itemVersionCount: number,
  ): Promise<void> {
    const avgCopiesPerOwner = distinctVersionOwners > 0 ? versionCopies / distinctVersionOwners : 0;
    const floor = abundanceFloor(avgCopiesPerOwner);

    let score: number;
    if (distinctParentItemOwners >= MIN_SAMPLE_COLLECTORS) {
      score = distinctParentItemOwners > 0 ? distinctVersionOwners / distinctParentItemOwners : 0;
    } else {
      score = itemVersionCount > 0 ? 1 / itemVersionCount : 1;
    }
    score = Math.max(score, floor);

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
