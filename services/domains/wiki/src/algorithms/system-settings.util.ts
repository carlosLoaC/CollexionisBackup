import { PrismaService } from '../prisma.service';

const cache = new Map<string, { value: string; expiresAt: number }>();
const DEFAULT_TTL_MS = 30_000;

async function getRawSetting(
  prisma: PrismaService,
  key: string,
  fallback: string,
  ttlMs = DEFAULT_TTL_MS,
): Promise<string> {
  const now = Date.now();
  const cached = cache.get(key);
  if (cached && cached.expiresAt > now) {
    return cached.value;
  }

  const row = await prisma.systemSetting.findUnique({
    where: { key },
    select: { value: true },
  });

  const value = String(row?.value ?? fallback);
  cache.set(key, { value, expiresAt: now + ttlMs });
  return value;
}

export async function getNumberSetting(
  prisma: PrismaService,
  key: string,
  fallback: number,
): Promise<number> {
  const value = await getRawSetting(prisma, key, String(fallback));
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

export async function getStringSetting(
  prisma: PrismaService,
  key: string,
  fallback: string,
): Promise<string> {
  return getRawSetting(prisma, key, fallback);
}

export async function getJsonSetting<T>(
  prisma: PrismaService,
  key: string,
  fallback: T,
): Promise<T> {
  const value = await getRawSetting(prisma, key, JSON.stringify(fallback));
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

export type SimilarityThresholds = {
  autoApproveMax: number;
  publisherReviewMin: number;
  communityVotingMin: number;
};

export async function getSimilarityThresholds(
  prisma: PrismaService,
  entityKey: 'publisher' | 'collectionType' | 'collectionTag' | 'collection' | 'item' | 'itemVersion',
): Promise<SimilarityThresholds> {
  const globalAuto = await getNumberSetting(prisma, 'wiki.similarity.threshold.auto_approve_max', 0.4);
  const globalPublisher = await getNumberSetting(prisma, 'wiki.similarity.threshold.publisher_review_min', 0.55);
  const globalCommunity = await getNumberSetting(prisma, 'wiki.similarity.threshold.community_voting_min', 0.75);

  const entityAuto = await getNumberSetting(
    prisma,
    `wiki.similarity.${entityKey}.threshold.auto_approve_max`,
    globalAuto,
  );
  const entityPublisher = await getNumberSetting(
    prisma,
    `wiki.similarity.${entityKey}.threshold.publisher_review_min`,
    globalPublisher,
  );
  const entityCommunity = await getNumberSetting(
    prisma,
    `wiki.similarity.${entityKey}.threshold.community_voting_min`,
    globalCommunity,
  );

  return {
    autoApproveMax: entityAuto,
    publisherReviewMin: entityPublisher,
    communityVotingMin: entityCommunity,
  };
}
