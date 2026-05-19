/**
 * Event-sourced incremental market-stats apply.
 *
 * Called from the trading hot-path (transactions confirmation) inside the SAME
 * Prisma transaction. Performs an O(1) delta update over Collection/Item/ItemVersion
 * accumulators — no aggregate scan, no HTTP fire-and-forget, no cascade chain.
 *
 * Counters: totalTransactionsCount, totalVolumeTraded
 * Derived:  marketPriceAvg = totalVolumeTraded / totalTransactionsCount
 * Bounds:   marketPriceMin = LEAST(min, price); marketPriceMax = GREATEST(max, price)
 * Last:     lastTransactionAt/Price/Currency from current event
 * First:    set on first transaction only
 *
 * NOTE: marketPriceMedian is NOT updated incrementally — it requires a scan and
 * stays out of the hot-path. The monthly reconciliation cron recomputes it.
 *
 * Audit: writes a TemplateChangeAudit row per affected level with Status=AUTO.
 */
import { Prisma } from '@collexionis/lib/prisma-client';

export interface IncrementalMarketStatsInput {
  transactionId: string;
  price: number;
  currency: string;
  occurredAt: Date;
  itemVersionId?: string | null;
  itemId?: string | null;
  collectionId?: string | null;
}

type Level = 'COLLECTION' | 'ITEM' | 'ITEM_VERSION';

async function applyOne(
  tx: Prisma.TransactionClient,
  level: Level,
  entityId: string,
  input: IncrementalMarketStatsInput,
): Promise<void> {
  const { price, currency, occurredAt, transactionId } = input;

  // Read current accumulators.
  let prev: any;
  if (level === 'COLLECTION') {
    prev = await tx.collection.findUnique({
      where: { id: entityId },
      select: {
        marketPriceMin: true,
        marketPriceMax: true,
        marketPriceCount: true,
        totalTransactionsCount: true,
        totalVolumeTraded: true,
        firstTransactionAt: true,
        marketPriceCurrency: true,
      },
    });
  } else if (level === 'ITEM') {
    prev = await tx.item.findUnique({
      where: { id: entityId },
      select: {
        marketPriceMin: true,
        marketPriceMax: true,
        marketPriceCount: true,
        totalTransactionsCount: true,
        totalVolumeTraded: true,
        firstTransactionAt: true,
        marketPriceCurrency: true,
      },
    });
  } else {
    prev = await tx.itemVersion.findUnique({
      where: { id: entityId },
      select: {
        marketPriceMin: true,
        marketPriceMax: true,
        marketPriceCount: true,
        totalTransactionsCount: true,
        totalVolumeTraded: true,
        firstTransactionAt: true,
        marketPriceCurrency: true,
      },
    });
  }
  if (!prev) return;

  const prevMin = prev.marketPriceMin != null ? Number(prev.marketPriceMin) : null;
  const prevMax = prev.marketPriceMax != null ? Number(prev.marketPriceMax) : null;
  const prevVolume = prev.totalVolumeTraded != null ? Number(prev.totalVolumeTraded) : 0;
  const prevTxCount = prev.totalTransactionsCount ?? 0;

  const newCount = prevTxCount + 1;
  const newVolume = Number((prevVolume + price).toFixed(2));
  const newAvg = Number((newVolume / newCount).toFixed(2));
  const newMin = prevMin == null ? price : Math.min(prevMin, price);
  const newMax = prevMax == null ? price : Math.max(prevMax, price);

  const data: any = {
    marketPriceMin: newMin as any,
    marketPriceMax: newMax as any,
    marketPriceAvg: newAvg as any,
    marketPriceCount: newCount,
    marketPriceCurrency: prev.marketPriceCurrency || currency,
    totalTransactionsCount: newCount,
    totalVolumeTraded: newVolume as any,
    marketStatsUpdatedAt: occurredAt,
    lastTransactionAt: occurredAt,
    lastTransactionPrice: price as any,
    lastTransactionCurrency: currency,
  };
  if (!prev.firstTransactionAt) data.firstTransactionAt = occurredAt;

  if (level === 'COLLECTION') {
    await tx.collection.update({ where: { id: entityId }, data });
  } else if (level === 'ITEM') {
    await tx.item.update({ where: { id: entityId }, data });
  } else {
    await tx.itemVersion.update({ where: { id: entityId }, data });
  }

  // Audit (Status=AUTO so it streams directly into Wiki).
  await tx.templateChangeAudit.create({
    data: {
      EntityType: level as any,
      EntityId: entityId,
      Field: 'marketStats',
      PreviousValue: {
        marketPriceMin: prevMin,
        marketPriceMax: prevMax,
        marketPriceCount: prevTxCount,
        totalVolumeTraded: prevVolume,
      } as any,
      NewValue: {
        marketPriceMin: newMin,
        marketPriceMax: newMax,
        marketPriceAvg: newAvg,
        marketPriceCount: newCount,
        totalVolumeTraded: newVolume,
        lastTransactionAt: occurredAt,
        lastTransactionPrice: price,
        lastTransactionCurrency: currency,
      } as any,
      ActorId: null,
      ActorType: 'SYSTEM' as any,
      Source: 'TRANSACTION_HOOK' as any,
      Status: 'AUTO' as any,
      TransactionId: transactionId,
    },
  });
}

/**
 * Apply incremental market-stats updates across the catalog hierarchy
 * (ItemVersion → Item → Collection) in a single Prisma transaction.
 */
export async function applyMarketStatsIncrementally(
  tx: Prisma.TransactionClient,
  input: IncrementalMarketStatsInput,
): Promise<void> {
  if (!Number.isFinite(input.price) || input.price <= 0) return;
  if (input.itemVersionId) await applyOne(tx, 'ITEM_VERSION', input.itemVersionId, input);
  if (input.itemId) await applyOne(tx, 'ITEM', input.itemId, input);
  if (input.collectionId) await applyOne(tx, 'COLLECTION', input.collectionId, input);
}
