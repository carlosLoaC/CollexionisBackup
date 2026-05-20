import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

// Hard per-page caps by distribution bucket (fraction of cappedLimit).
// Prevents a single high-score bucket from crowding out diversity.
const SESSION_BUCKET_CAP_RELEVANCE = 0.55; // max ~55 % of page from relevance events
const SESSION_BUCKET_CAP_ADJACENT = 0.25;  // max ~25 % of page from adjacent events
// exploration is uncapped — it's rare and always welcome

// Well-known username for the system author profile ("Collexionis"). The
// row is created by `scripts/seed-collexionis-system-actor.mjs`. We resolve
// it lazily on the first feed request, then cache for the lifetime of the
// service instance — the avatar URL never changes between deploys.
const SYSTEM_AUTHOR_USERNAME = 'collexionis';
const SYSTEM_AUTHOR_FALLBACK_NAME = 'Collexionis';
const SYSTEM_AUTHOR_FALLBACK_AVATAR = 'https://www.collexionis.com/brand/logo-cx.png';
const SYSTEM_AUTHOR_FALLBACK_HERO = 'https://www.collexionis.com/brand/wordmark-removebg.png';

export interface ComposedFeedParams {
  page: number;
  limit: number;
  placement: string;
  cursor?: string;
  actorId?: string;
  debugScores?: boolean;
  countryCode?: string;
  language?: string;
  sessionDepth?: number;
  interactionScore?: number;
  fatigueScore?: number;
  noveltyPreference?: number;
}

export type FeedCardType =
  | 'USER_POST'
  | 'SYSTEM_EVENT'
  | 'SPONSORED_AD'
  | 'COLLECTION_HIGHLIGHT'
  | 'TRADE_ACTIVITY'
  | 'WIKI_UPDATE';

@Injectable()
export class FeedService {
  constructor(private readonly prisma: PrismaService) {}

  // Cached on first lookup; survives for the life of the singleton service.
  private systemAuthorPromise: Promise<{
    actorId: string | null;
    authorName: string;
    avatarUrl: string;
  }> | null = null;

  private async resolveSystemAuthor(): Promise<{
    actorId: string | null;
    authorName: string;
    avatarUrl: string;
  }> {
    if (this.systemAuthorPromise) return this.systemAuthorPromise;
    this.systemAuthorPromise = (async () => {
      try {
        const profile = await this.prisma.profile.findUnique({
          where: { username: SYSTEM_AUTHOR_USERNAME },
          select: {
            displayName: true,
            avatarUrl: true,
            actor: { select: { id: true } },
          },
        });
        return {
          actorId: profile?.actor?.id ?? null,
          authorName: profile?.displayName ?? SYSTEM_AUTHOR_FALLBACK_NAME,
          avatarUrl: profile?.avatarUrl ?? SYSTEM_AUTHOR_FALLBACK_AVATAR,
        };
      } catch {
        return {
          actorId: null,
          authorName: SYSTEM_AUTHOR_FALLBACK_NAME,
          avatarUrl: SYSTEM_AUTHOR_FALLBACK_AVATAR,
        };
      }
    })();
    return this.systemAuthorPromise;
  }

  async getComposedFeed(params: ComposedFeedParams) {
    const { page = 1, limit = 20 } = params;
    const skip = (page - 1) * limit;
    const cappedLimit = Math.max(1, Math.min(limit, 50));
    const parsedCursor = this.decodeCursor(params.cursor);
    const baseTake = parsedCursor ? cappedLimit * 6 : cappedLimit;
    const baseSkip = parsedCursor ? 0 : skip;

    const [posts, systemPosts, systemAuthor] = await Promise.all([
      this.prisma.post.findMany({
        where: { clanId: null },
        skip: baseSkip,
        take: baseTake,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          authorActorId: true,
          title: true,
          content: true,
          imageUrl: true,
          likesCount: true,
          commentsCount: true,
          createdAt: true,
        },
      }),
      this.prisma.systemPost.findMany({
        where: params.actorId
          ? { OR: [{ targetActorId: null }, { targetActorId: params.actorId }] }
          : { targetActorId: null },
        skip: baseSkip,
        take: baseTake * 2,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          templateKey: true,
          templateData: true,
          targetActorId: true,
          title: true,
          renderedBody: true,
          imageUrl: true,
          createdAt: true,
        },
      }),
      this.resolveSystemAuthor(),
    ]);

    const postCards = posts.map((post) => ({
      id: post.id,
      type: 'USER_POST' as FeedCardType,
      createdAt: post.createdAt.toISOString(),
      score: this.scoreUserPost(post),
      payload: {
        title: post.title ?? null,
        content: post.content,
        authorId: post.authorActorId,
      },
    }));

    const systemCards = systemPosts.map((systemPost) => {
      const templateData = this.asRecord(systemPost.templateData);
      const rankingSeedScore = this.getNumericValue(templateData, 'rankingSeedScore') ?? 0;
      const distributionBucket = this.getStringValue(templateData, 'distributionBucket') ?? 'exploration';

      return {
        id: systemPost.id,
        type: 'SYSTEM_EVENT' as FeedCardType,
        createdAt: systemPost.createdAt.toISOString(),
        score: this.scoreSystemPost({
          rankingSeedScore,
          distributionBucket,
          isActorTargeted: Boolean(params.actorId && systemPost.targetActorId === params.actorId),
          createdAt: systemPost.createdAt,
        }),
        payload: {
          title: systemPost.title ?? null,
          content: systemPost.renderedBody,
          renderedBody: systemPost.renderedBody,
          imageUrl: systemPost.imageUrl ?? SYSTEM_AUTHOR_FALLBACK_HERO,
          templateKey: systemPost.templateKey,
          targetActorId: systemPost.targetActorId,
          rankingSeedScore,
          distributionBucket,
          // System publications are always authored by Collexionis. We
          // surface the canonical identity here so any client (mobile, web,
          // future surfaces) renders the right name + avatar without having
          // to know about the system actor by convention.
          authorName: systemAuthor.authorName,
          authorAvatarUrl: systemAuthor.avatarUrl,
          authorActorId: systemAuthor.actorId,
          publisherName: systemAuthor.authorName,
          avatarUrl: systemAuthor.avatarUrl,
        },
      };
    });

    const ranked = [...postCards, ...systemCards].sort((a, b) => this.compareFeedCards(a, b));
    const filteredByCursor = parsedCursor
      ? ranked.filter((card) => this.compareFeedCardWithCursor(card, parsedCursor) > 0)
      : ranked;
    const capped = this.enforceSessionBucketCaps(filteredByCursor, cappedLimit);
    const sliced = capped.slice(0, cappedLimit);
    const data = sliced
      .map(({ score, ...card }) => card);
    const scoreDebug = params.debugScores
      ? sliced.map((card) => ({
          id: card.id,
          type: card.type,
          score: card.score,
          createdAt: card.createdAt,
        }))
      : undefined;
    const scoreDebugSummary = params.debugScores
      ? this.buildScoreDebugSummary(sliced)
      : undefined;
    const tail = sliced[sliced.length - 1] ?? null;
    const nextCursor = tail
      ? this.encodeCursor({
          score: tail.score,
          createdAt: tail.createdAt,
          stableKey: this.buildStableKey(tail.type, tail.id),
        })
      : null;

    const adLoadRatio = this.resolveAdLoadRatio(params);
    const variant = this.resolveVariant(params);

    return {
      data,
      meta: {
        total: data.length,
        page,
        adLoadRatio,
        adInsertions: [],
        policy: {
          variant,
          placement: params.placement,
        },
        signals: {
          actorScoped: Boolean(params.actorId),
          systemEventsConsidered: systemCards.length,
        },
        nextCursor,
        scoreDebug,
        scoreDebugSummary,
      },
    };
  }

  /**
   * Enforces per-page hard caps by distribution bucket to preserve feed diversity.
   * Cards that exceed their bucket cap are moved to overflow and appended only
   * if uncapped buckets leave slots unfilled.
   */
  private enforceSessionBucketCaps<
    T extends { type: FeedCardType; payload: Record<string, unknown> },
  >(cards: T[], limit: number): T[] {
    const maxRelevance = Math.ceil(limit * SESSION_BUCKET_CAP_RELEVANCE);
    const maxAdjacent = Math.ceil(limit * SESSION_BUCKET_CAP_ADJACENT);
    const bucketCount: Record<string, number> = {};
    const accepted: T[] = [];
    const overflow: T[] = [];

    for (const card of cards) {
      if (card.type !== 'SYSTEM_EVENT') {
        accepted.push(card);
        continue;
      }
      const bucket = this.getStringValue(card.payload, 'distributionBucket') ?? 'exploration';
      const cap =
        bucket === 'relevance' ? maxRelevance
        : bucket === 'adjacent' ? maxAdjacent
        : Infinity; // exploration and unknowns: uncapped
      const current = bucketCount[bucket] ?? 0;
      if (current < cap) {
        accepted.push(card);
        bucketCount[bucket] = current + 1;
      } else {
        overflow.push(card);
      }
    }

    // Strict hard-cap mode: refill only with cards that still satisfy cap rules.
    // If the inventory is mostly capped buckets, we return fewer cards than limit.
    if (accepted.length < limit && overflow.length > 0) {
      for (const card of overflow) {
        if (accepted.length >= limit) break;

        const bucket = this.getStringValue(card.payload, 'distributionBucket') ?? 'exploration';
        const cap =
          bucket === 'relevance' ? maxRelevance
          : bucket === 'adjacent' ? maxAdjacent
          : Infinity;
        const current = bucketCount[bucket] ?? 0;
        if (current < cap) {
          accepted.push(card);
          bucketCount[bucket] = current + 1;
        }
      }
    }

    return accepted;
  }

  private buildScoreDebugSummary(
    cards: Array<{
      type: FeedCardType;
      score: number;
      payload: Record<string, unknown>;
    }>,
  ): {
    avgScoreByType: Record<string, number>;
    topBucketMix: Record<string, number>;
  } {
    const scoreBuckets = new Map<string, { sum: number; count: number }>();
    const bucketMix = new Map<string, number>();

    for (const card of cards) {
      const scoreState = scoreBuckets.get(card.type) || { sum: 0, count: 0 };
      scoreState.sum += card.score;
      scoreState.count += 1;
      scoreBuckets.set(card.type, scoreState);

      const distributionBucket =
        card.type === 'SYSTEM_EVENT'
          ? this.getStringValue(card.payload, 'distributionBucket') || 'unclassified'
          : 'user_post';
      bucketMix.set(distributionBucket, (bucketMix.get(distributionBucket) || 0) + 1);
    }

    const avgScoreByType: Record<string, number> = {};
    for (const [type, state] of scoreBuckets.entries()) {
      avgScoreByType[type] = Number((state.sum / Math.max(1, state.count)).toFixed(4));
    }

    const total = Math.max(1, cards.length);
    const topBucketMix: Record<string, number> = {};
    for (const [bucket, count] of bucketMix.entries()) {
      topBucketMix[bucket] = Number((count / total).toFixed(4));
    }

    return {
      avgScoreByType,
      topBucketMix,
    };
  }

  private compareFeedCards(
    a: { score: number; createdAt: string; type: FeedCardType; id: string },
    b: { score: number; createdAt: string; type: FeedCardType; id: string },
  ): number {
    const byScore = b.score - a.score;
    if (byScore !== 0) return byScore;

    const byDate = Date.parse(b.createdAt) - Date.parse(a.createdAt);
    if (byDate !== 0) return byDate;

    return this.buildStableKey(b.type, b.id).localeCompare(this.buildStableKey(a.type, a.id));
  }

  private compareFeedCardWithCursor(
    card: { score: number; createdAt: string; type: FeedCardType; id: string },
    cursor: { score: number; createdAt: string; stableKey: string },
  ): number {
    const pseudoCard = {
      score: cursor.score,
      createdAt: cursor.createdAt,
      type: 'SYSTEM_EVENT' as FeedCardType,
      id: cursor.stableKey,
    };
    const cardStableKey = this.buildStableKey(card.type, card.id);
    const pseudoCursorCard = {
      score: pseudoCard.score,
      createdAt: pseudoCard.createdAt,
      type: 'SYSTEM_EVENT' as FeedCardType,
      id: pseudoCard.id,
    };

    const byScore = pseudoCursorCard.score - card.score;
    if (byScore !== 0) return byScore;

    const byDate = Date.parse(pseudoCursorCard.createdAt) - Date.parse(card.createdAt);
    if (byDate !== 0) return byDate;

    return cursor.stableKey.localeCompare(cardStableKey);
  }

  private buildStableKey(type: FeedCardType, id: string): string {
    return `${type}:${id}`;
  }

  private encodeCursor(cursor: { score: number; createdAt: string; stableKey: string }): string {
    return Buffer.from(JSON.stringify(cursor), 'utf8').toString('base64url');
  }

  private decodeCursor(cursor?: string): { score: number; createdAt: string; stableKey: string } | null {
    if (!cursor) return null;
    try {
      const decoded = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')) as {
        score?: unknown;
        createdAt?: unknown;
        stableKey?: unknown;
      };
      if (
        typeof decoded.score !== 'number' ||
        typeof decoded.createdAt !== 'string' ||
        typeof decoded.stableKey !== 'string'
      ) {
        return null;
      }
      if (Number.isNaN(decoded.score) || Number.isNaN(Date.parse(decoded.createdAt))) return null;
      return {
        score: decoded.score,
        createdAt: decoded.createdAt,
        stableKey: decoded.stableKey,
      };
    } catch {
      return null;
    }
  }

  private scoreUserPost(post: {
    likesCount: number;
    commentsCount: number;
    createdAt: Date;
  }): number {
    const ageHours = Math.max(0, (Date.now() - post.createdAt.getTime()) / (1000 * 60 * 60));
    const recencyBoost = Math.max(0, 1 - ageHours / 72);
    const engagement = Math.min(1, (post.likesCount * 0.02) + (post.commentsCount * 0.05));
    return Number((0.45 + recencyBoost * 0.35 + engagement * 0.2).toFixed(4));
  }

  private scoreSystemPost(input: {
    rankingSeedScore: number;
    distributionBucket: string;
    isActorTargeted: boolean;
    createdAt: Date;
  }): number {
    const ageHours = Math.max(0, (Date.now() - input.createdAt.getTime()) / (1000 * 60 * 60));
    const recencyBoost = Math.max(0, 1 - ageHours / 48);
    const bucketWeight: Record<string, number> = {
      relevance: 0.22,
      adjacent: 0.14,
      exploration: 0.08,
    };
    const targetedBoost = input.isActorTargeted ? 0.16 : 0;
    const bucketBoost = bucketWeight[input.distributionBucket] ?? 0.06;
    const score = input.rankingSeedScore * 0.6 + recencyBoost * 0.24 + bucketBoost + targetedBoost;
    return Number(Math.max(0, Math.min(1.2, score)).toFixed(4));
  }

  private asRecord(data: unknown): Record<string, unknown> {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return {};
    return data as Record<string, unknown>;
  }

  private getNumericValue(record: Record<string, unknown>, key: string): number | null {
    const value = record[key];
    if (typeof value !== 'number' || Number.isNaN(value)) return null;
    return value;
  }

  private getStringValue(record: Record<string, unknown>, key: string): string | null {
    const value = record[key];
    return typeof value === 'string' && value.length > 0 ? value : null;
  }

  private resolveAdLoadRatio(params: ComposedFeedParams): number {
    // Placement-aware ad density — keep low for beta
    if (params.placement === 'MOBILE_HOME') return 0.12;
    if (params.placement === 'WEB_PUBLIC_SHOWCASE') return 0.08;
    return 0.1;
  }

  private resolveVariant(params: ComposedFeedParams): 'A' | 'B' {
    // Simple deterministic A/B split based on sessionDepth parity
    const depth = params.sessionDepth ?? 0;
    return depth % 2 === 0 ? 'A' : 'B';
  }
}
