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

/**
 * Minimum distinct collectors required for empirical owner-rate to be
 * statistically meaningful. Below this we fall back to catalog-uniform
 * probability, then apply duplicate-abundance floors so an item that
 * already shows clear pack-distribution evidence (e.g. one user holding
 * many copies) cannot be reported as rare.
 */
const MIN_SAMPLE_COLLECTORS = 5;

function probabilityToRarity(score: number): string {
  for (const tier of RARITY_THRESHOLDS) {
    if (score < tier.threshold) return tier.value;
  }
  return 'COMMON';
}

/**
 * Duplicate abundance ⇒ not rare. The presence of multiple copies of the
 * same item per collector is direct evidence the item is over-distributed
 * in packs, regardless of how many distinct collectors hold one. This
 * function returns the MIN rarityScore allowed given an avg-copies signal.
 */
function abundanceFloor(avgCopiesPerOwner: number): number {
  if (avgCopiesPerOwner >= 5) return 0.5;  // COMMON tier
  if (avgCopiesPerOwner >= 3) return 0.35; // UNCOMMON tier
  if (avgCopiesPerOwner >= 2) return 0.15; // RARE tier
  return 0;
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

  // -----------------------------------------------------------------------
  // Distinct-owner counters — read denormalized columns maintained atomically
  // by the SQL trigger `inv_useritem_owners` (see migration 2026-05-19).
  // -----------------------------------------------------------------------

  /**
   * Distinct platform-wide collectors (UserItem.UserId, counted-status only).
   * Single-scalar query backed by the `UserItem(Status,UpdatedAt)` index.
   * Used as the global denominator for Collection / Tag rarity.
   */
  private async countDistinctGlobalOwners(): Promise<number> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ n: bigint }>>(
      `SELECT COUNT(DISTINCT "UserId")::bigint AS n FROM "UserItem" WHERE "Status" NOT IN ('Pending','Inactive')`,
    );
    return Number(rows?.[0]?.n ?? 0);
  }

  /**
   * Distinct collectors of any item under a CollectionTag (no denormalized
   * column exists at the tag level, so we run one indexed query).
   */
  private async countDistinctTagOwners(tagId: string): Promise<number> {
    const rows = await this.prisma.$queryRawUnsafe<Array<{ n: bigint }>>(
      `SELECT COUNT(DISTINCT ui."UserId")::bigint AS n
       FROM "UserItem" ui
       JOIN "Item" i ON i.id = ui."ItemId"
       JOIN "Collection" c ON c.id = i."collectionId"
       WHERE ui."Status" NOT IN ('Pending','Inactive') AND c."collectionTagId" = $1`,
      tagId,
    );
    return Number(rows?.[0]?.n ?? 0);
  }

  /**
   * Item rarity = empirical owner-presence rate (with duplicate-abundance floor).
   *
   * Primary signal: fraction of distinct collectors of the collection who
   * own ≥1 copy of this item. This is the statistically meaningful metric
   * — a single user hoarding many duplicates of one item does NOT inflate
   * its rarity.
   *
   * Floor: if avg copies/owner ≥ N, duplicate abundance directly signals
   * pack over-distribution → item cannot be reported as rare.
   *
   * Fallback: with too few distinct collectors (beta scale), empirical
   * rate is noisy → use catalog-uniform probability.
   *
   * COST: 1 indexed point read (+ 1 conditional count on small-sample path).
   * Distinct-owner counts come from denormalized columns maintained by
   * SQL trigger `inv_useritem_owners`.
   */
  async recalculateItemRarity(itemId: string, collectionId: string): Promise<void> {
    const item = await this.prisma.item.findUnique({
      where: { id: itemId },
      select: {
        totalOwners: true,
        totalCopiesReported: true,
        collection: { select: { totalOwners: true } },
      },
    });
    if (!item) return;

    const distinctItemOwners = item.totalOwners ?? 0;
    const distinctCollectionOwners = item.collection?.totalOwners ?? 0;
    const itemCopies = item.totalCopiesReported ?? 0;
    const avgCopiesPerOwner = distinctItemOwners > 0 ? itemCopies / distinctItemOwners : 0;
    const floor = abundanceFloor(avgCopiesPerOwner);

    let score: number;
    if (distinctCollectionOwners >= MIN_SAMPLE_COLLECTORS) {
      score = distinctCollectionOwners > 0 ? distinctItemOwners / distinctCollectionOwners : 0;
    } else {
      // Beta-scale sample is too small to be empirically meaningful.
      const collectionItemsTotal = await this.prisma.item.count({
        where: { collectionId, suggestionStatus: 'APPROVED' },
      });
      score = collectionItemsTotal > 0 ? 1 / collectionItemsTotal : 1;
    }
    // Duplicate abundance overrides any "rare" verdict.
    score = Math.max(score, floor);

    await this.prisma.item.update({
      where: { id: itemId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
        rarityScoreUpdatedAt: new Date(),
      },
    });
  }

  /**
   * ItemVersion rarity = empirical owner-presence rate against the broader
   * collection population.
   *
   * Numerator   = ItemVersion.totalOwners (distinct UserId in UserItemVersion).
   * Denominator = Collection.totalOwners (union of UserItem + UserItemVersion
   *               owners — distinct users who collect anything from this
   *               collection). Using the collection-level denominator unifies
   *               the comparison space across base items and variants, which
   *               live in different ownership tables.
   *
   * Abundance floor needs copies/owners for the same population, so we count
   * UserItemVersion rows for this variant (1 indexed query, no scan).
   *
   * COST: 1 point read + 1 indexed count (+ 1 conditional count on small-sample path).
   */
  async recalculateItemVersionRarity(itemVersionId: string, itemId: string): Promise<void> {
    const [version, versionCopies] = await Promise.all([
      this.prisma.itemVersion.findUnique({
        where: { id: itemVersionId },
        select: {
          totalOwners: true,
          item: { select: { collection: { select: { totalOwners: true } } } },
        },
      }),
      this.prisma.userItemVersion.count({ where: { ItemVersionId: itemVersionId } }),
    ]);
    if (!version) return;

    const distinctVersionOwners = version.totalOwners ?? 0;
    const distinctCollectionOwners = version.item?.collection?.totalOwners ?? 0;
    const avgCopiesPerOwner = distinctVersionOwners > 0 ? versionCopies / distinctVersionOwners : 0;
    const floor = abundanceFloor(avgCopiesPerOwner);

    let score: number;
    if (distinctCollectionOwners >= MIN_SAMPLE_COLLECTORS) {
      score = distinctCollectionOwners > 0 ? distinctVersionOwners / distinctCollectionOwners : 0;
    } else {
      const totalVersionsInItem = await this.prisma.itemVersion.count({
        where: { itemId, suggestionStatus: 'APPROVED' },
      });
      score = totalVersionsInItem > 0 ? 1 / totalVersionsInItem : 1;
    }
    score = Math.max(score, floor);

    await this.prisma.itemVersion.update({
      where: { id: itemVersionId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
        rarityScoreUpdatedAt: new Date(),
      },
    });
  }

  /**
   * Collection rarity = empirical collector-fraction across the platform.
   *
   * Primary signal: distinct users who collect this collection / distinct
   * users with any inventory. Falls back to catalog weight (items in this
   * collection / items globally) when global user base is too small to be
   * empirically meaningful.
   *
   * COST: 1 point read + 1 scalar query for global owners.
   */
  async recalculateCollectionRarity(collectionId: string): Promise<void> {
    const collection = await this.prisma.collection.findUnique({
      where: { id: collectionId },
      select: { totalOwners: true },
    });
    if (!collection) return;

    const distinctCollectionOwners = collection.totalOwners ?? 0;
    const distinctGlobalOwners = await this.countDistinctGlobalOwners();

    let score: number;
    if (distinctGlobalOwners >= MIN_SAMPLE_COLLECTORS) {
      score = distinctGlobalOwners > 0 ? distinctCollectionOwners / distinctGlobalOwners : 0;
    } else {
      // Small platform-wide sample — use catalog weight as proxy.
      const [colItems, allItems] = await Promise.all([
        this.prisma.item.count({ where: { collectionId } }),
        this.prisma.item.count(),
      ]);
      score = allItems > 0 ? colItems / allItems : 1;
    }

    // Empirical zero with real global owners → fall back to catalog weight,
    // never claim "mythic" for a collection literally nobody collects yet.
    if (score === 0 && distinctGlobalOwners > 0) {
      const [colItems, allItems] = await Promise.all([
        this.prisma.item.count({ where: { collectionId } }),
        this.prisma.item.count(),
      ]);
      score = allItems > 0 ? colItems / allItems : 0.01;
    }

    await this.prisma.collection.update({
      where: { id: collectionId },
      data: {
        rarityScore: score,
        rarity: probabilityToRarity(score) as any,
        rarityScoreUpdatedAt: new Date(),
      },
    });
  }

  /**
   * Tag rarity = distinct collectors of any item under this tag /
   * distinct global collectors. Falls back to catalog weight at small scale.
   *
   * COST: 2 scalar queries (no denormalized owner counter at tag level).
   */
  async recalculateTagRarity(tagId: string): Promise<void> {
    const [distinctTagOwners, distinctGlobalOwners] = await Promise.all([
      this.countDistinctTagOwners(tagId),
      this.countDistinctGlobalOwners(),
    ]);

    let score: number;
    if (distinctGlobalOwners >= MIN_SAMPLE_COLLECTORS) {
      score = distinctGlobalOwners > 0 ? distinctTagOwners / distinctGlobalOwners : 0;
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
