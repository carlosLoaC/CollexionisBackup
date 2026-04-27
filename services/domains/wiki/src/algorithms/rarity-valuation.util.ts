import { PrismaService } from '../prisma.service';
import { getJsonSetting, getNumberSetting } from './system-settings.util';

type RarityWeights = Record<string, number>;

const DEFAULT_RARITY_WEIGHTS: RarityWeights = {
  common: 1,
  uncommon: 2,
  rare: 4,
  epic: 8,
  legendary: 16,
  mythic: 24,
};

function normalizeRarity(value?: string | null): string {
  return String(value || '').trim().toLowerCase();
}

export async function calculateRarityFromSignals(
  prisma: PrismaService,
  input: {
    totalOwners?: number | null;
    totalListings?: number | null;
    popularityScore?: number | null;
    estimatedValue?: number | null;
  },
): Promise<string> {
  const buckets = await getJsonSetting<string[]>(
    prisma,
    'wiki.rarity.allowed_values',
    ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'],
  );

  const formula = await getJsonSetting<{
    ownerWeight: number;
    listingWeight: number;
    popularityWeight: number;
    valueWeight: number;
  }>(
    prisma,
    'wiki.rarity.formula.weights',
    {
      ownerWeight: 0.35,
      listingWeight: 0.2,
      popularityWeight: 0.2,
      valueWeight: 0.25,
    },
  );

  const owner = Number(input.totalOwners ?? 0);
  const listing = Number(input.totalListings ?? 0);
  const popularity = Number(input.popularityScore ?? 0);
  const value = Number(input.estimatedValue ?? 0);

  const ownerNorm = owner > 0 ? 1 / (1 + Math.log10(owner + 1)) : 1;
  const listingNorm = listing > 0 ? 1 / (1 + Math.log10(listing + 1)) : 1;
  const popularityNorm = Math.max(0, Math.min(1, popularity / 100));
  const valueNorm = value > 0 ? Math.min(1, Math.log10(value + 1) / 3) : 0;

  const raw =
    ownerNorm * formula.ownerWeight +
    listingNorm * formula.listingWeight +
    popularityNorm * formula.popularityWeight +
    valueNorm * formula.valueWeight;

  const score = Math.max(0, Math.min(1, raw));

  const safeBuckets = buckets.map((b) => normalizeRarity(b)).filter(Boolean);
  if (!safeBuckets.length) return 'common';

  const idx = Math.min(safeBuckets.length - 1, Math.floor(score * safeBuckets.length));
  return safeBuckets[idx] || 'common';
}

export async function calculateValueSummary(
  prisma: PrismaService,
  values: Array<number | null | undefined>,
) {
  const sanitized = values
    .map((v) => Number(v ?? 0))
    .filter((v) => Number.isFinite(v) && v > 0)
    .sort((a, b) => a - b);

  const multiplier = await getNumberSetting(prisma, 'wiki.value.auto_multiplier', 1);

  if (!sanitized.length) {
    return { min: null, max: null, avg: null };
  }

  const min = sanitized[0] * multiplier;
  const max = sanitized[sanitized.length - 1] * multiplier;
  const avg = (sanitized.reduce((acc, v) => acc + v, 0) / sanitized.length) * multiplier;

  return {
    min: Number(min.toFixed(2)),
    max: Number(max.toFixed(2)),
    avg: Number(avg.toFixed(2)),
  };
}

export async function getRarityWeight(
  prisma: PrismaService,
  rarity?: string | null,
): Promise<number> {
  const weights = await getJsonSetting<RarityWeights>(
    prisma,
    'wiki.rarity.weight_map',
    DEFAULT_RARITY_WEIGHTS,
  );

  const key = normalizeRarity(rarity);
  return Number(weights[key] ?? 0);
}
