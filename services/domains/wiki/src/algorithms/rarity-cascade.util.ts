import { PrismaService } from '../prisma.service';

/**
 * Rarity cascade — derives Item.rarityScore from its ItemVersions' rarityScore (weighted by totalOwners),
 * and Collection.rarityScore from its Items' rarityScore.
 *
 * Bucketed `rarity` (string) is recomputed via the same buckets as ItemVersion when score changes meaningfully.
 */

const BUCKETS = ['common', 'uncommon', 'rare', 'epic', 'legendary', 'mythic'];

function bucketFromScore(score: number): string {
  const clamped = Math.max(0, Math.min(1, score));
  const idx = Math.min(BUCKETS.length - 1, Math.floor(clamped * BUCKETS.length));
  return BUCKETS[idx] || 'common';
}

function weightedAvg(items: Array<{ score: number; weight: number }>): number | null {
  const valid = items.filter((i) => Number.isFinite(i.score));
  if (!valid.length) return null;
  const totalWeight = valid.reduce((acc, i) => acc + Math.max(0.01, i.weight || 0.01), 0);
  const sum = valid.reduce((acc, i) => acc + i.score * Math.max(0.01, i.weight || 0.01), 0);
  return sum / totalWeight;
}

export async function recomputeItemRarityFromVersions(
  prisma: PrismaService,
  itemId: string,
): Promise<void> {
  const versions = await prisma.itemVersion.findMany({
    where: { itemId },
    select: { rarityScore: true, totalOwners: true },
  });
  if (!versions.length) return;
  const inputs = versions.map((v) => ({
    score: v.rarityScore != null ? Number(v.rarityScore as any) : NaN,
    weight: Number(v.totalOwners ?? 0) + 1,
  }));
  const avg = weightedAvg(inputs);
  if (avg == null) return;
  await prisma.item.update({
    where: { id: itemId },
    data: {
      rarityScore: avg as any,
      rarity: bucketFromScore(avg) as any,
      rarityScoreUpdatedAt: new Date(),
    },
  });
}

export async function recomputeCollectionRarityFromItems(
  prisma: PrismaService,
  collectionId: string,
): Promise<void> {
  const items = await prisma.item.findMany({
    where: { collectionId },
    select: { rarityScore: true, totalOwners: true },
  });
  if (!items.length) return;
  const inputs = items.map((i) => ({
    score: i.rarityScore != null ? Number(i.rarityScore as any) : NaN,
    weight: Number(i.totalOwners ?? 0) + 1,
  }));
  const avg = weightedAvg(inputs);
  if (avg == null) return;
  await prisma.collection.update({
    where: { id: collectionId },
    data: {
      rarityScore: avg as any,
      rarity: bucketFromScore(avg) as any,
      rarityScoreUpdatedAt: new Date(),
    },
  });
}

export async function recomputeRarityCascade(
  prisma: PrismaService,
  input: { itemId?: string | null; collectionId?: string | null },
): Promise<void> {
  if (input.itemId) await recomputeItemRarityFromVersions(prisma, input.itemId);
  if (input.collectionId) await recomputeCollectionRarityFromItems(prisma, input.collectionId);
}
