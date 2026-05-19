import { PrismaService } from '../prisma.service';
import { writeWikiAudit } from '../audit/wiki-audit.util';

/**
 * Market price aggregation — STRICT RULE:
 * Only COMPLETED TradingTransaction rows with a settled price contribute to market stats.
 * Inventory listings, user-estimated values and gifts NEVER affect Min/Max/Avg/Median/Count.
 *
 * Aggregation is performed in three layers:
 *   ItemVersion → from its own completed transactions
 *   Item        → from its versions' completed transactions
 *   Collection  → from its items' completed transactions
 *
 * Each write is mirrored to TemplateChangeAudit so we have lossless history.
 */

export type MarketPriceLevel = 'COLLECTION' | 'ITEM' | 'ITEM_VERSION';

export interface MarketPriceStats {
  min: number | null;
  max: number | null;
  avg: number | null;
  median: number | null;
  count: number;
  currency: string | null;
  lastTransactionAt: Date | null;
  lastTransactionPrice: number | null;
  lastTransactionCurrency: string | null;
}

interface SettledRow {
  SettledPrice: any;
  SettledCurrency: string | null;
  SettledAt: Date | null;
  CompletedAt: Date | null;
}

const EXCLUDED_TX_TYPES = ['GIFT'];

function toNumber(value: unknown): number | null {
  if (value == null) return null;
  const n = typeof value === 'number' ? value : Number(value as any);
  return Number.isFinite(n) && n > 0 ? n : null;
}

function median(sorted: number[]): number | null {
  if (!sorted.length) return null;
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

function pickDominantCurrency(rows: SettledRow[]): string | null {
  const tally = new Map<string, number>();
  for (const r of rows) {
    const c = (r.SettledCurrency || '').trim().toUpperCase();
    if (!c) continue;
    tally.set(c, (tally.get(c) || 0) + 1);
  }
  let best: { currency: string; count: number } | null = null;
  for (const [currency, count] of tally) {
    if (!best || count > best.count) best = { currency, count };
  }
  return best?.currency || null;
}

function summarize(rows: SettledRow[]): MarketPriceStats {
  const prices: number[] = [];
  let last: { at: Date; price: number; currency: string | null } | null = null;
  for (const r of rows) {
    const price = toNumber(r.SettledPrice);
    if (price == null) continue;
    prices.push(price);
    const at = r.SettledAt || r.CompletedAt;
    if (at && (!last || at.getTime() > last.at.getTime())) {
      last = { at, price, currency: r.SettledCurrency || null };
    }
  }
  if (!prices.length) {
    return {
      min: null, max: null, avg: null, median: null, count: 0,
      currency: null, lastTransactionAt: null, lastTransactionPrice: null, lastTransactionCurrency: null,
    };
  }
  const sorted = [...prices].sort((a, b) => a - b);
  const sum = prices.reduce((acc, v) => acc + v, 0);
  return {
    min: Number(sorted[0].toFixed(2)),
    max: Number(sorted[sorted.length - 1].toFixed(2)),
    avg: Number((sum / prices.length).toFixed(2)),
    median: Number(((median(sorted) ?? 0)).toFixed(2)),
    count: prices.length,
    currency: pickDominantCurrency(rows),
    lastTransactionAt: last?.at ?? null,
    lastTransactionPrice: last ? Number(last.price.toFixed(2)) : null,
    lastTransactionCurrency: last?.currency ?? null,
  };
}

async function fetchSettledRows(
  prisma: PrismaService,
  level: MarketPriceLevel,
  entityId: string,
): Promise<SettledRow[]> {
  const where: any = {
    Status: 'COMPLETED',
    HasUnresolvedDispute: false,
    SettledPrice: { not: null },
    Type: { notIn: EXCLUDED_TX_TYPES },
  };
  if (level === 'ITEM_VERSION') where.ItemVersionId = entityId;
  else if (level === 'ITEM') where.ItemId = entityId;
  else where.CollectionId = entityId;

  const rows = await prisma.tradingTransaction.findMany({
    where,
    select: { SettledPrice: true, SettledCurrency: true, SettledAt: true, CompletedAt: true },
  });
  return rows as unknown as SettledRow[];
}

async function writeStatsToCatalog(
  prisma: PrismaService,
  level: MarketPriceLevel,
  entityId: string,
  stats: MarketPriceStats,
  context: { transactionId?: string | null; source: string },
): Promise<void> {
  const data = {
    marketPriceMin: stats.min as any,
    marketPriceMax: stats.max as any,
    marketPriceAvg: stats.avg as any,
    marketPriceMedian: stats.median as any,
    marketPriceCount: stats.count,
    marketPriceCurrency: stats.currency,
    marketStatsUpdatedAt: new Date(),
    lastTransactionAt: stats.lastTransactionAt,
    lastTransactionPrice: stats.lastTransactionPrice as any,
    lastTransactionCurrency: stats.lastTransactionCurrency,
  };

  let previous: any = null;
  if (level === 'ITEM_VERSION') {
    previous = await prisma.itemVersion.findUnique({
      where: { id: entityId },
      select: {
        marketPriceMin: true, marketPriceMax: true, marketPriceAvg: true, marketPriceMedian: true,
        marketPriceCount: true, marketPriceCurrency: true,
      },
    });
    await prisma.itemVersion.update({ where: { id: entityId }, data });
  } else if (level === 'ITEM') {
    previous = await prisma.item.findUnique({
      where: { id: entityId },
      select: {
        marketPriceMin: true, marketPriceMax: true, marketPriceAvg: true, marketPriceMedian: true,
        marketPriceCount: true, marketPriceCurrency: true,
      },
    });
    await prisma.item.update({ where: { id: entityId }, data });
  } else {
    previous = await prisma.collection.findUnique({
      where: { id: entityId },
      select: {
        marketPriceMin: true, marketPriceMax: true, marketPriceAvg: true, marketPriceMedian: true,
        marketPriceCount: true, marketPriceCurrency: true,
      },
    });
    await prisma.collection.update({ where: { id: entityId }, data });
  }

  // Audit — TemplateChangeAudit row per recompute (lossless history).
  try {
    await (prisma as any).templateChangeAudit.create({
      data: {
        EntityType: level,
        EntityId: entityId,
        Field: 'marketPriceStats',
        PreviousValue: previous ? (previous as any) : undefined,
        NewValue: {
          min: stats.min, max: stats.max, avg: stats.avg, median: stats.median,
          count: stats.count, currency: stats.currency,
          lastTransactionAt: stats.lastTransactionAt,
          lastTransactionPrice: stats.lastTransactionPrice,
          lastTransactionCurrency: stats.lastTransactionCurrency,
        },
        ActorId: null,
        ActorType: 'SYSTEM',
        Source: context.source as any,
        TransactionId: context.transactionId || null,
      },
    });
  } catch (err) {
    // Audit must never break primary write.
    console.warn(`[market-aggregation] audit write failed (${level}:${entityId}): ${String(err)}`);
  }

  // Mirror into AuditLog for cross-domain visibility.
  try {
    await writeWikiAudit(prisma, {
      action: 'WIKI_MARKET_STATS_RECOMPUTE',
      entity: level === 'ITEM_VERSION' ? 'ItemVersion' : level === 'ITEM' ? 'Item' : 'Collection',
      entityId,
      actorType: 'SYSTEM',
      metadata: {
        source: context.source,
        transactionId: context.transactionId || null,
        stats,
      },
    });
  } catch {
    /* ignore */
  }
}

/**
 * Recompute stats for a single ItemVersion from its completed transactions.
 */
export async function recomputeItemVersionMarketStats(
  prisma: PrismaService,
  itemVersionId: string,
  context: { transactionId?: string | null; source?: string } = {},
): Promise<MarketPriceStats> {
  const rows = await fetchSettledRows(prisma, 'ITEM_VERSION', itemVersionId);
  const stats = summarize(rows);
  await writeStatsToCatalog(prisma, 'ITEM_VERSION', itemVersionId, stats, {
    transactionId: context.transactionId || null,
    source: context.source || 'AGGREGATION',
  });
  return stats;
}

/**
 * Recompute stats for an Item from ALL its versions' completed transactions.
 * Aggregator pulls directly from TradingTransaction.ItemId so the math matches
 * the per-version recompute even if some legacy rows lack ItemVersionId.
 */
export async function recomputeItemMarketStats(
  prisma: PrismaService,
  itemId: string,
  context: { transactionId?: string | null; source?: string } = {},
): Promise<MarketPriceStats> {
  const rows = await fetchSettledRows(prisma, 'ITEM', itemId);
  const stats = summarize(rows);
  await writeStatsToCatalog(prisma, 'ITEM', itemId, stats, {
    transactionId: context.transactionId || null,
    source: context.source || 'AGGREGATION',
  });
  return stats;
}

/**
 * Recompute stats for a Collection from ALL its items' completed transactions.
 */
export async function recomputeCollectionMarketStats(
  prisma: PrismaService,
  collectionId: string,
  context: { transactionId?: string | null; source?: string } = {},
): Promise<MarketPriceStats> {
  const rows = await fetchSettledRows(prisma, 'COLLECTION', collectionId);
  const stats = summarize(rows);
  await writeStatsToCatalog(prisma, 'COLLECTION', collectionId, stats, {
    transactionId: context.transactionId || null,
    source: context.source || 'AGGREGATION',
  });
  return stats;
}

/**
 * Cascade recompute triggered by a freshly settled transaction.
 * Order: ItemVersion → Item → Collection.
 */
export async function recomputeCascadeFromTransaction(
  prisma: PrismaService,
  input: {
    transactionId: string;
    itemVersionId?: string | null;
    itemId?: string | null;
    collectionId?: string | null;
  },
): Promise<{
  itemVersion: MarketPriceStats | null;
  item: MarketPriceStats | null;
  collection: MarketPriceStats | null;
}> {
  const ctx = { transactionId: input.transactionId, source: 'TRANSACTION_HOOK' };
  const itemVersion = input.itemVersionId
    ? await recomputeItemVersionMarketStats(prisma, input.itemVersionId, ctx)
    : null;
  const item = input.itemId
    ? await recomputeItemMarketStats(prisma, input.itemId, ctx)
    : null;
  const collection = input.collectionId
    ? await recomputeCollectionMarketStats(prisma, input.collectionId, ctx)
    : null;
  return { itemVersion, item, collection };
}
