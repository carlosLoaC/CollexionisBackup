import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from './prisma.service';

/**
 * Rarity probability thresholds (collectibles industry standard).
 *
 * The rarityScore is the probability [0, 1] that a given entity
 * appears in a randomly-chosen inventory entry on the platform.
 * Lower probability → higher rarity.
 */
const RARITY_THRESHOLDS: Array<{ threshold: number; value: string }> = [
  { threshold: 0.001, value: 'MYTHIC' },
  { threshold: 0.01,  value: 'LEGENDARY' },
  { threshold: 0.05,  value: 'EPIC' },
  { threshold: 0.15,  value: 'RARE' },
  { threshold: 0.35,  value: 'UNCOMMON' },
  { threshold: Infinity, value: 'COMMON' },
];

function probabilityToRarity(score: number): string {
  for (const tier of RARITY_THRESHOLDS) {
    if (score < tier.threshold) return tier.value;
  }
  return 'COMMON';
}

@Injectable()
export class CatalogStatsService {
  private readonly logger = new Logger(CatalogStatsService.name);

  constructor(private readonly prisma: PrismaService) {}

  // -----------------------------------------------------------------------
  // Public orchestrators — called from inventory write hooks
  // -----------------------------------------------------------------------

  /** Triggered after a UserItem entry is created or updated. */
  async recalculateOnItemEntry(itemId: string): Promise<void> {
    try {
      const item = await this.prisma.item.findUnique({
        where: { id: itemId },
        select: { id: true, collectionId: true },
      });
      if (!item) return;

      // Market stats (min/max/avg/count/lastTransaction*) are owned by the
      // trading event-sourced hot-path. Inventory mutations only refresh rarity.
      await Promise.all([
        this.recalculateItemRarity(itemId, item.collectionId),
        this.recalculateCollectionRarity(item.collectionId),
      ]);

      const col = await this.prisma.collection.findUnique({
        where: { id: item.collectionId },
        select: { collectionTagId: true },
      });
      if (col?.collectionTagId) {
        await this.recalculateTagRarity(col.collectionTagId);
      }
    } catch (err) {
      this.logger.warn(`recalculateOnItemEntry(${itemId}) failed: ${String(err)}`);
    }
  }

  /** Triggered after a UserItemVersion entry is created or updated. */
  async recalculateOnItemVersionEntry(itemVersionId: string): Promise<void> {
    try {
      const version = await this.prisma.itemVersion.findUnique({
        where: { id: itemVersionId },
        select: { id: true, itemId: true },
      });
      if (!version) return;

      await this.recalculateItemVersionRarity(itemVersionId, version.itemId);
      await this.recalculateOnItemEntry(version.itemId);
    } catch (err) {
      this.logger.warn(`recalculateOnItemVersionEntry(${itemVersionId}) failed: ${String(err)}`);
    }
  }

  /** Triggered after a UserCollection entry is created or updated. */
  async recalculateOnCollectionEntry(collectionId: string): Promise<void> {
    try {
      // Market stats (min/max/avg/lastTransaction*) are owned by the trading
      // event-sourced hot-path. Inventory mutations only refresh rarity.
      await this.recalculateCollectionRarity(collectionId);

      const col = await this.prisma.collection.findUnique({
        where: { id: collectionId },
        select: { collectionTagId: true },
      });
      if (col?.collectionTagId) {
        await this.recalculateTagRarity(col.collectionTagId);
      }
    } catch (err) {
      this.logger.warn(`recalculateOnCollectionEntry(${collectionId}) failed: ${String(err)}`);
    }
  }

  // -----------------------------------------------------------------------
  // Price aggregation
  // -----------------------------------------------------------------------

  async recalculateItemPrices(itemId: string): Promise<void> {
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

  async recalculateItemVersionPrices(itemVersionId: string): Promise<void> {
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

  async recalculateCollectionPrices(collectionId: string): Promise<void> {
    // Aggregate over the live UserCollection rows. We use CurrentEstimatedValue for
    // the price distribution (min/max/avg/median/count) and PricePaid + Currency to
    // surface the most recent purchase as `lastTransaction*` so the inspector can
    // show "ultimo valor pagado / fecha".
    const agg = await this.prisma.userCollection.aggregate({
      where: { CollectionId: collectionId, CurrentEstimatedValue: { not: null } },
      _min: { CurrentEstimatedValue: true },
      _max: { CurrentEstimatedValue: true },
      _avg: { CurrentEstimatedValue: true },
      _count: { CurrentEstimatedValue: true },
    });

    // Median: cheap pull of the priced rows (already filtered by the index on
    // CollectionId). For very large catalogs this can be replaced by a pg
    // percentile_disc query, but for current scale this is fine.
    const pricedRows = await this.prisma.userCollection.findMany({
      where: { CollectionId: collectionId, CurrentEstimatedValue: { not: null } },
      select: { CurrentEstimatedValue: true, Currency: true },
    });
    const sorted = pricedRows
      .map((r: any) => Number(r.CurrentEstimatedValue))
      .filter((n: number) => Number.isFinite(n))
      .sort((a: number, b: number) => a - b);
    let median: number | null = null;
    if (sorted.length === 1) median = sorted[0];
    else if (sorted.length > 1) {
      const mid = Math.floor(sorted.length / 2);
      median = sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
    }
    // Currency mode (most-used currency in the priced sample).
    const currencyTally = new Map<string, number>();
    for (const r of pricedRows as any[]) {
      const c = String(r?.Currency || '').trim().toUpperCase();
      if (!c) continue;
      currencyTally.set(c, (currencyTally.get(c) || 0) + 1);
    }
    let dominantCurrency: string | null = null;
    let dominantCount = 0;
    for (const [c, n] of currencyTally.entries()) {
      if (n > dominantCount) {
        dominantCurrency = c;
        dominantCount = n;
      }
    }

    // Last transaction = most recently created/updated UserCollection row that
    // has a non-null PricePaid (purchase event).
    const lastPurchase = await this.prisma.userCollection.findFirst({
      where: { CollectionId: collectionId, PricePaid: { not: null } },
      select: { PricePaid: true, Currency: true, UpdatedAt: true, CreatedAt: true },
      orderBy: [{ UpdatedAt: 'desc' }, { CreatedAt: 'desc' }],
    });

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        marketPriceMin: agg._min.CurrentEstimatedValue,
        marketPriceMax: agg._max.CurrentEstimatedValue,
        marketPriceAvg: agg._avg.CurrentEstimatedValue,
        marketPriceMedian: median as any,
        marketPriceCount: agg._count.CurrentEstimatedValue,
        marketPriceCurrency: dominantCurrency,
        marketStatsUpdatedAt: new Date(),
        lastTransactionAt: lastPurchase?.UpdatedAt || lastPurchase?.CreatedAt || null,
        lastTransactionPrice: (lastPurchase?.PricePaid as any) ?? null,
        lastTransactionCurrency: (lastPurchase?.Currency as any) ?? null,
      },
    });
  }

  /**
   * Recompute the parent UserCollection's economic rollup from its children
   * UserItems. Called whenever a UserItem with a UserCollectionId mutates.
   *
   * IMPORTANT: UserCollection.PricePaid is the user-set BUNDLE price and is
   * NEVER overwritten here. It represents "what I paid for this collection as
   * a whole" and must be preserved across all item mutations.
   *
   * Only CurrentEstimatedValue (the market rollup from items) is updated, as it
   * is fully derived from items and has no user-intent semantics.
   * The ValueSummary.TotalPricePaid shown in the inspector is computed at query
   * time from items directly (see buildValueSummaryByUserCollection), so the
   * bundle price and item totals are always cleanly separated.
   *
   * - CurrentEstimatedValue  = SUM(UserItem.CurrentEstimatedValue) — derived only
   * - PricePaid              = NOT TOUCHED — user-set bundle price is protected
   * - Currency               = dominant currency from the children (or kept as-is)
   */
  async recalculateUserCollectionTotals(userCollectionId: string): Promise<void> {
    if (!userCollectionId) return;
    try {
      const rows = await this.prisma.userItem.findMany({
        where: { UserCollectionId: userCollectionId },
        select: { CurrentEstimatedValue: true, Currency: true },
      });
      let totalEst = 0;
      const currencyTally = new Map<string, number>();
      for (const row of rows as any[]) {
        if (row?.CurrentEstimatedValue != null) totalEst += Number(row.CurrentEstimatedValue);
        const c = String(row?.Currency || '').trim().toUpperCase();
        if (c) currencyTally.set(c, (currencyTally.get(c) || 0) + 1);
      }
      let dominantCurrency: string | null = null;
      let dominantCount = 0;
      for (const [c, n] of currencyTally.entries()) {
        if (n > dominantCount) {
          dominantCurrency = c;
          dominantCount = n;
        }
      }
      // Only update the estimated rollup — PricePaid (bundle price) is user-protected.
      const data: any = {
        CurrentEstimatedValue: rows.length > 0 && totalEst > 0 ? totalEst : null,
      };
      if (dominantCurrency) data.Currency = dominantCurrency;
      await this.prisma.userCollection.update({
        where: { Id: userCollectionId },
        data,
      });
      // Catalog Collection.market* fields are NOT touched here — they are the
      // event-sourced contract from completed transactions, not user estimates.
    } catch (err) {
      this.logger.warn(`recalculateUserCollectionTotals(${userCollectionId}) failed: ${String(err)}`);
    }
  }

  // -----------------------------------------------------------------------
  // Rarity calculation
  // -----------------------------------------------------------------------

  /**
   * Item rarity = P(item | collection)
   *   = count(UserItem where ItemId = itemId)
   *     / count(UserItem where item.collectionId = collectionId)
   * Falls back to uniform probability if no inventory data yet.
   */
  async recalculateItemRarity(itemId: string, collectionId: string): Promise<void> {
    const [itemCount, collectionTotal, collectionItemsTotal] = await Promise.all([
      this.prisma.userItem.count({ where: { ItemId: itemId } }),
      this.prisma.userItem.count({ where: { item: { collectionId } } }),
      this.prisma.item.count({ where: { collectionId, suggestionStatus: 'APPROVED' } }),
    ]);

    let score: number;
    if (collectionTotal > 0) {
      score = itemCount / collectionTotal;
    } else {
      // No inventory yet — use catalog-based uniform probability
      score = collectionItemsTotal > 0 ? 1 / collectionItemsTotal : 1;
    }

    await this.prisma.item.update({
      where: { id: itemId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }

  /**
   * ItemVersion rarity = P(version | item)
   *   = count(UserItemVersion where ItemVersionId = versionId)
   *     / count(UserItemVersion where itemVersion.itemId = itemId)
   * Falls back to uniform probability if no inventory data yet.
   */
  async recalculateItemVersionRarity(itemVersionId: string, itemId: string): Promise<void> {
    const [versionCount, itemVersionTotal, totalVersionsInItem] = await Promise.all([
      this.prisma.userItemVersion.count({ where: { ItemVersionId: itemVersionId } }),
      this.prisma.userItemVersion.count({ where: { itemVersion: { itemId } } }),
      this.prisma.itemVersion.count({ where: { itemId, suggestionStatus: 'APPROVED' } }),
    ]);

    let score: number;
    if (itemVersionTotal > 0) {
      score = versionCount / itemVersionTotal;
    } else {
      score = totalVersionsInItem > 0 ? 1 / totalVersionsInItem : 1;
    }

    await this.prisma.itemVersion.update({
      where: { id: itemVersionId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }

  /**
   * Collection rarity = compound probability:
   *   P(tag) × P(collection | tag)
   *   = (tagItems / globalItems) × (collectionItems / tagItems)
   *   = collectionItems / globalItems
   *
   * This naturally encodes the compound structure: a collection in a very
   * large tag (many items globally) will have a lower probability, while
   * a collection that is heavily catalogued stands out inside its tag.
   */
  async recalculateCollectionRarity(collectionId: string): Promise<void> {
    const [collectionTotal, globalTotal] = await Promise.all([
      this.prisma.userItem.count({ where: { item: { collectionId } } }),
      this.prisma.userItem.count(),
    ]);

    let score: number;
    if (globalTotal > 0) {
      score = collectionTotal / globalTotal;
    } else {
      // No inventory at all — fall back to catalog-based weight
      const [colItems, allItems] = await Promise.all([
        this.prisma.item.count({ where: { collectionId } }),
        this.prisma.item.count(),
      ]);
      score = allItems > 0 ? colItems / allItems : 1;
    }

    // If the score is exactly 0 and there is real inventory globally,
    // this collection has no owned items — treat as uncommon/rare minimum
    if (score === 0 && globalTotal > 0) {
      const colItems = await this.prisma.item.count({ where: { collectionId } });
      const allItems = await this.prisma.item.count();
      score = allItems > 0 ? colItems / allItems : 0.01;
    }

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }

  /**
   * Tag rarity = P(tag) = inventory items from this tag / all inventory items.
   */
  async recalculateTagRarity(tagId: string): Promise<void> {
    const [tagTotal, globalTotal] = await Promise.all([
      this.prisma.userItem.count({ where: { item: { collection: { collectionTagId: tagId } } } }),
      this.prisma.userItem.count(),
    ]);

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
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
      },
    });
  }
}
