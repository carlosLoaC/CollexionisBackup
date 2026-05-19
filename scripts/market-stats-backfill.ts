/**
 * One-shot backfill of event-sourced market accumulators.
 *
 * Rebuilds Collection / Item / ItemVersion accumulators from completed
 * TradingTransaction rows with a settled price. Idempotent: resets accumulators
 * to zero, then walks completed transactions in chronological order applying
 * deltas, exactly mirroring the hot-path logic.
 *
 * Run via:  pnpm tsx scripts/market-stats-backfill.mjs
 *           (or)  node --import tsx scripts/market-stats-backfill.mjs
 */
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@collexionis/lib/prisma-client';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { Pool } from 'pg';

function parseEnvValue(filePath: string, keys: string[]): string | null {
  if (!existsSync(filePath)) return null;
  const lines = readFileSync(filePath, 'utf8').split(/\r?\n/);
  for (const key of keys) {
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      if (!line.startsWith(`${key}=`)) continue;
      return line.slice(key.length + 1).trim();
    }
  }
  return null;
}

const envFile = path.join(process.cwd(), 'services', 'domains', 'trading', '.env.dev');
const connectionString =
  process.env.DATABASE_URL_SESSION
  || process.env.DATABASE_URL
  || parseEnvValue(envFile, ['DATABASE_URL_SESSION', 'DATABASE_URL']);
if (!connectionString) throw new Error('DATABASE_URL is required');
const adapter = new PrismaPg(new Pool({ connectionString }));
const prisma = new PrismaClient({ adapter });

type Level = 'COLLECTION' | 'ITEM' | 'ITEM_VERSION';

const STATS_RESET = {
  marketPriceMin: null as any,
  marketPriceMax: null as any,
  marketPriceAvg: null as any,
  marketPriceMedian: null as any,
  marketPriceCount: 0,
  marketPriceCurrency: null as any,
  totalTransactionsCount: 0,
  totalVolumeTraded: 0 as any,
  firstTransactionAt: null as any,
  lastTransactionAt: null as any,
  lastTransactionPrice: null as any,
  lastTransactionCurrency: null as any,
  marketStatsUpdatedAt: new Date(),
};

async function reset(): Promise<void> {
  console.log('[backfill] resetting accumulators on Collection/Item/ItemVersion…');
  await prisma.collection.updateMany({ data: STATS_RESET as any });
  await prisma.item.updateMany({ data: STATS_RESET as any });
  await prisma.itemVersion.updateMany({ data: STATS_RESET as any });
}

const accumulators = new Map<
  string,
  {
    level: Level;
    id: string;
    min: number | null;
    max: number | null;
    count: number;
    volume: number;
    currency: string | null;
    first: Date | null;
    lastAt: Date | null;
    lastPrice: number | null;
    lastCurrency: string | null;
    prices: number[];
  }
>();

function key(level: Level, id: string) {
  return `${level}:${id}`;
}

function getAcc(level: Level, id: string) {
  const k = key(level, id);
  let acc = accumulators.get(k);
  if (!acc) {
    acc = {
      level,
      id,
      min: null,
      max: null,
      count: 0,
      volume: 0,
      currency: null,
      first: null,
      lastAt: null,
      lastPrice: null,
      lastCurrency: null,
      prices: [],
    };
    accumulators.set(k, acc);
  }
  return acc;
}

function applyEvent(level: Level, id: string, price: number, currency: string, at: Date) {
  const acc = getAcc(level, id);
  acc.count += 1;
  acc.volume += price;
  acc.min = acc.min == null ? price : Math.min(acc.min, price);
  acc.max = acc.max == null ? price : Math.max(acc.max, price);
  if (!acc.first) acc.first = at;
  if (!acc.lastAt || at.getTime() > acc.lastAt.getTime()) {
    acc.lastAt = at;
    acc.lastPrice = price;
    acc.lastCurrency = currency;
  }
  if (!acc.currency) acc.currency = currency;
  acc.prices.push(price);
}

function median(prices: number[]): number | null {
  if (!prices.length) return null;
  const sorted = [...prices].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

async function flush(): Promise<void> {
  console.log(`[backfill] flushing ${accumulators.size} entities…`);
  for (const acc of accumulators.values()) {
    const avg = acc.count > 0 ? acc.volume / acc.count : null;
    const med = median(acc.prices);
    const data: any = {
      marketPriceMin: acc.min as any,
      marketPriceMax: acc.max as any,
      marketPriceAvg: avg != null ? Number(avg.toFixed(2)) : null,
      marketPriceMedian: med != null ? Number(med.toFixed(2)) : null,
      marketPriceCount: acc.count,
      marketPriceCurrency: acc.currency,
      totalTransactionsCount: acc.count,
      totalVolumeTraded: Number(acc.volume.toFixed(2)) as any,
      firstTransactionAt: acc.first,
      lastTransactionAt: acc.lastAt,
      lastTransactionPrice: acc.lastPrice as any,
      lastTransactionCurrency: acc.lastCurrency,
      marketStatsUpdatedAt: new Date(),
    };
    if (acc.level === 'COLLECTION') {
      await prisma.collection.update({ where: { id: acc.id }, data }).catch(() => null);
    } else if (acc.level === 'ITEM') {
      await prisma.item.update({ where: { id: acc.id }, data }).catch(() => null);
    } else {
      await prisma.itemVersion.update({ where: { id: acc.id }, data }).catch(() => null);
    }
  }
}

async function run(): Promise<void> {
  await reset();

  const txRows = await prisma.tradingTransaction.findMany({
    where: {
      Status: 'COMPLETED',
      HasUnresolvedDispute: false,
      SettledPrice: { not: null },
      Type: { notIn: ['GIFT'] as any },
    },
    select: {
      Id: true,
      SettledPrice: true,
      SettledCurrency: true,
      SettledAt: true,
      CompletedAt: true,
      CollectionId: true,
      ItemId: true,
      ItemVersionId: true,
    },
    orderBy: [{ CompletedAt: 'asc' }, { CreatedAt: 'asc' }],
  });

  console.log(`[backfill] processing ${txRows.length} completed transactions…`);
  for (const tx of txRows as any[]) {
    const price = Number(tx.SettledPrice);
    if (!Number.isFinite(price) || price <= 0) continue;
    const currency = String(tx.SettledCurrency || 'USD');
    const at = tx.SettledAt || tx.CompletedAt || new Date();
    if (tx.ItemVersionId) applyEvent('ITEM_VERSION', tx.ItemVersionId, price, currency, at);
    if (tx.ItemId) applyEvent('ITEM', tx.ItemId, price, currency, at);
    if (tx.CollectionId) applyEvent('COLLECTION', tx.CollectionId, price, currency, at);
  }

  await flush();
  console.log('[backfill] done.');
}

run()
  .catch((err) => {
    console.error('[backfill] failed:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
