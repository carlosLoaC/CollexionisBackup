import type { SocialEventEnvelope } from '@collexionis/lib/contracts';
import { OwnershipStatus, Prisma } from '@collexionis/lib/prisma-client';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

export interface SocialEventPublisherResult {
  scanned: number;
  published: number;
  skipped: number;
  errors: number;
}

export interface SocialEventAuditMatrixResult {
  windowMs: number;
  generatedAt: string;
  totalRowsScanned: number;
  totalAutoEventPosts: number;
  targetedPostsCount: number;
  globalPostsCount: number;
  countByTemplateKey: Record<string, number>;
  countByBucket: Record<string, number>;
  countBySourceDomain: Record<string, number>;
  countByEntityType: Record<string, number>;
  avgScoreByTemplateKey: Record<string, number>;
  topTemplates: Array<{ templateKey: string; count: number }>;
  lastCreatedAt: string | null;
}

interface WindowStats {
  count: number;
  avg: number;
  min: number;
  max: number;
  lastSeen: Date;
}

@Injectable()
export class SocialEventPublisherJob {
  private readonly logger = new Logger(SocialEventPublisherJob.name);
  private readonly defaultScanWindowMs = 6 * 60 * 60 * 1000;
  private readonly marketBaselineWindowMs = 30 * 60 * 60 * 1000;
  private readonly dedupeCooldownWindowMs = 24 * 60 * 60 * 1000;
  private readonly maxTargetActorsPerEvent = 40;
  private readonly holdersMilestones = [5, 10, 25, 50, 100, 250, 500, 1000];
  private readonly athThresholdRatio = 0.01;
  private readonly atlThresholdRatio = 0.01;
  private readonly priceSpikeThresholdRatio = 0.18;
  private readonly defaultAuditWindowMs = 24 * 60 * 60 * 1000;
  private readonly maxAuditRows = 5000;

  constructor(private readonly prisma: PrismaService) {}

  async run(options?: {
    events?: SocialEventEnvelope[];
    dryRun?: boolean;
    maxEvents?: number;
  }): Promise<SocialEventPublisherResult> {
    const candidates = options?.events?.length
      ? options.events
      : await this.collectCandidates(options?.maxEvents ?? 50);

    const uniqueCandidates = this.dedupeByKey(candidates);
    const recentlyPublishedKeys = await this.loadRecentlyPublishedDedupeKeys();
    const publishQueue = uniqueCandidates.filter((event) => {
      const key = event.dedupeKey || event.eventId;
      return !key || !recentlyPublishedKeys.has(key);
    });
    const selectedQueue = this.applyDistributionMix(
      publishQueue,
      Math.max(1, Math.min(options?.maxEvents ?? 50, publishQueue.length || 1)),
    );

    const summary: SocialEventPublisherResult = {
      scanned: uniqueCandidates.length,
      published: 0,
      skipped: uniqueCandidates.length - selectedQueue.length,
      errors: 0,
    };

    if (!selectedQueue.length) {
      this.logger.log('SocialEventPublisherJob: no candidates to publish');
      return summary;
    }

    const systemActor = await this.prisma.actor.findFirst({
      where: { role: 'SYSTEM', status: 'ACTIVE' },
      select: { id: true },
    });

    if (!systemActor?.id) {
      this.logger.warn('SocialEventPublisherJob: no active SYSTEM actor found, skipping publish pass');
      summary.skipped = uniqueCandidates.length;
      return summary;
    }

    for (const event of selectedQueue) {
      try {
        const rendered = this.renderEvent(event);
        const distributionBucket = this.classifyDistributionBucket(event);
        const audienceHint = await this.buildAudienceHint(event);
        const rankingSeedScore = this.computeRankingSeedScore(event, distributionBucket);
        const publishTargets = this.resolvePublishTargets(audienceHint);
        const shouldCreatePublicPost = distributionBucket !== 'relevance' || publishTargets.targetActorIds.length === 0;
        const templateData = {
          ...(event.payload || {}),
          dedupeKey: event.dedupeKey,
          eventId: event.eventId,
          distributionBucket,
          audienceHint,
          rankingSeedScore,
        };

        if (options?.dryRun) {
          summary.published += 1;
          continue;
        }

        const targetActorIds = publishTargets.targetActorIds.slice(0, this.maxTargetActorsPerEvent);
        const systemPosts =
          targetActorIds.length > 0
            ? await Promise.all(
                targetActorIds.map((targetActorId) =>
                  this.prisma.systemPost.create({
                    data: {
                      templateKey: event.eventType,
                      templateData: templateData as Prisma.InputJsonValue,
                      targetActorId,
                      relatedItemId: event.entityType === 'item' ? event.entityId : null,
                      relatedCollectionId: event.entityType === 'collection' ? event.entityId : null,
                      title: rendered.title,
                      renderedBody: rendered.body,
                      imageUrl: rendered.imageUrl,
                    },
                    select: { id: true },
                  }),
                ),
              )
            : [
                await this.prisma.systemPost.create({
                  data: {
                    templateKey: event.eventType,
                    templateData: templateData as Prisma.InputJsonValue,
                    targetActorId: null,
                    relatedItemId: event.entityType === 'item' ? event.entityId : null,
                    relatedCollectionId: event.entityType === 'collection' ? event.entityId : null,
                    title: rendered.title,
                    renderedBody: rendered.body,
                    imageUrl: rendered.imageUrl,
                  },
                  select: { id: true },
                }),
              ];

        if (shouldCreatePublicPost) {
          await this.prisma.post.create({
            data: {
              authorActorId: systemActor.id,
              clanId: null,
              title: rendered.title,
              content: rendered.body,
              imageUrl: rendered.imageUrl,
            },
          });
        }

        summary.published += 1;
        this.logger.debug(
          `SocialEventPublisherJob: published ${event.eventType} for ${event.entityType}:${event.entityId} (systemPosts=${systemPosts.length})`,
        );
      } catch (error) {
        summary.errors += 1;
        this.logger.error(
          `SocialEventPublisherJob: failed publishing ${event.eventType} (${event.eventId})`,
          error as any,
        );
      }
    }

    summary.skipped = Math.max(0, summary.scanned - summary.published - summary.errors);
    return summary;
  }

  async getAuditMatrix(options?: {
    windowMs?: number;
    maxRows?: number;
  }): Promise<SocialEventAuditMatrixResult> {
    const now = Date.now();
    const requestedWindow = Number(options?.windowMs || this.defaultAuditWindowMs);
    const windowMs = Number.isFinite(requestedWindow)
      ? Math.max(60_000, Math.min(requestedWindow, 7 * 24 * 60 * 60 * 1000))
      : this.defaultAuditWindowMs;
    const requestedRows = Number(options?.maxRows || this.maxAuditRows);
    const maxRows = Number.isFinite(requestedRows)
      ? Math.max(200, Math.min(requestedRows, this.maxAuditRows))
      : this.maxAuditRows;
    const since = new Date(now - windowMs);

    const rows = await this.prisma.systemPost.findMany({
      where: { createdAt: { gte: since } },
      orderBy: { createdAt: 'desc' },
      take: maxRows,
      select: {
        templateKey: true,
        templateData: true,
        targetActorId: true,
        createdAt: true,
      },
    });

    const countByTemplateKey: Record<string, number> = {};
    const countByBucket: Record<string, number> = {};
    const countBySourceDomain: Record<string, number> = {};
    const countByEntityType: Record<string, number> = {};
    const scoreSumByTemplateKey: Record<string, number> = {};
    const scoreCountByTemplateKey: Record<string, number> = {};
    let targetedPostsCount = 0;
    let globalPostsCount = 0;
    let totalAutoEventPosts = 0;
    let lastCreatedAt: string | null = null;

    for (const row of rows) {
      const data = this.asObject(row.templateData);
      const eventId = this.asString(data.eventId);
      const dedupeKey = this.asString(data.dedupeKey);

      // Only include rows generated by SocialEventPublisherJob.
      if (!eventId || !dedupeKey) continue;

      totalAutoEventPosts += 1;
      if (!lastCreatedAt) {
        lastCreatedAt = row.createdAt.toISOString();
      }

      const bucket = this.asString(data.distributionBucket) || 'unknown';
      const audienceHint = this.asObject(data.audienceHint);
      const entityType = this.asString(audienceHint.entityType) || 'unknown';
      const sourceDomain = this.inferSourceDomain(row.templateKey, eventId);
      const seedScore = typeof data.rankingSeedScore === 'number'
        ? data.rankingSeedScore
        : null;

      countByTemplateKey[row.templateKey] = (countByTemplateKey[row.templateKey] || 0) + 1;
      countByBucket[bucket] = (countByBucket[bucket] || 0) + 1;
      countBySourceDomain[sourceDomain] = (countBySourceDomain[sourceDomain] || 0) + 1;
      countByEntityType[entityType] = (countByEntityType[entityType] || 0) + 1;

      if (seedScore !== null && Number.isFinite(seedScore)) {
        scoreSumByTemplateKey[row.templateKey] = (scoreSumByTemplateKey[row.templateKey] || 0) + seedScore;
        scoreCountByTemplateKey[row.templateKey] = (scoreCountByTemplateKey[row.templateKey] || 0) + 1;
      }

      if (row.targetActorId) {
        targetedPostsCount += 1;
      } else {
        globalPostsCount += 1;
      }
    }

    const avgScoreByTemplateKey: Record<string, number> = {};
    for (const [templateKey, sum] of Object.entries(scoreSumByTemplateKey)) {
      const count = Math.max(1, scoreCountByTemplateKey[templateKey] || 1);
      avgScoreByTemplateKey[templateKey] = Number((sum / count).toFixed(4));
    }

    const topTemplates = Object.entries(countByTemplateKey)
      .map(([templateKey, count]) => ({ templateKey, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 10);

    return {
      windowMs,
      generatedAt: new Date().toISOString(),
      totalRowsScanned: rows.length,
      totalAutoEventPosts,
      targetedPostsCount,
      globalPostsCount,
      countByTemplateKey,
      countByBucket,
      countBySourceDomain,
      countByEntityType,
      avgScoreByTemplateKey,
      topTemplates,
      lastCreatedAt,
    };
  }

  private async loadRecentlyPublishedDedupeKeys(): Promise<Set<string>> {
    const since = new Date(Date.now() - this.dedupeCooldownWindowMs);
    const rows = await this.prisma.systemPost.findMany({
      where: {
        createdAt: { gte: since },
      },
      orderBy: { createdAt: 'desc' },
      take: 500,
      select: {
        templateData: true,
      },
    });

    const keys = new Set<string>();
    for (const row of rows) {
      const maybeKey = this.extractDedupeKeyFromTemplateData(row.templateData);
      if (maybeKey) keys.add(maybeKey);
    }

    return keys;
  }

  private extractDedupeKeyFromTemplateData(data: Prisma.JsonValue): string | null {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return null;
    const record = data as Record<string, unknown>;
    return typeof record.dedupeKey === 'string' ? record.dedupeKey : null;
  }

  private applyDistributionMix(events: SocialEventEnvelope[], limit: number): SocialEventEnvelope[] {
    if (!events.length) return [];
    if (events.length <= limit) return events;

    const ordered = [...events].sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
    const buckets: Record<'relevance' | 'adjacent' | 'exploration', SocialEventEnvelope[]> = {
      relevance: [],
      adjacent: [],
      exploration: [],
    };

    for (const event of ordered) {
      buckets[this.classifyDistributionBucket(event)].push(event);
    }

    const targetRelevance = Math.floor(limit * 0.7);
    const targetAdjacent = Math.floor(limit * 0.2);
    const targetExploration = Math.max(0, limit - targetRelevance - targetAdjacent);

    const selected: SocialEventEnvelope[] = [];
    const take = (bucket: Array<SocialEventEnvelope>, count: number) => {
      while (count > 0 && bucket.length > 0 && selected.length < limit) {
        selected.push(bucket.shift() as SocialEventEnvelope);
        count -= 1;
      }
    };

    take(buckets.relevance, targetRelevance);
    take(buckets.adjacent, targetAdjacent);
    take(buckets.exploration, targetExploration);

    const leftovers = [...buckets.relevance, ...buckets.adjacent, ...buckets.exploration];
    while (selected.length < limit && leftovers.length > 0) {
      selected.push(leftovers.shift() as SocialEventEnvelope);
    }

    return selected;
  }

  private classifyDistributionBucket(event: SocialEventEnvelope): 'relevance' | 'adjacent' | 'exploration' {
    if (
      event.eventType === 'trading.first_trade_completed' ||
      event.eventType === 'catalog.new_variant_validated' ||
      event.eventType === 'community.first_copy_found' ||
      event.eventType === 'market.first_sale_recorded' ||
      event.eventType === 'market.ath_price' ||
      event.eventType === 'market.atl_price' ||
      event.eventType === 'market.price_spike'
    ) {
      return 'relevance';
    }

    if (
      event.eventType === 'governance.wiki_entity_approved' ||
      event.eventType === 'catalog.rarity_reclassified' ||
      event.eventType === 'community.holders_milestone' ||
      event.eventType === 'trading.trade_volume_milestone'
    ) {
      return 'adjacent';
    }

    return 'exploration';
  }

  private async buildAudienceHint(event: SocialEventEnvelope): Promise<{
    mode: 'global' | 'targeted';
    reason: 'ownership-proximity' | 'trade-counterparty' | 'ecosystem-discovery';
    targetActorIds?: string[];
    entityType: SocialEventEnvelope['entityType'];
    entityId: string;
  }> {
    const ownershipTargets = await this.resolveOwnershipTargets(event);
    if (ownershipTargets.length > 0) {
      return {
        mode: 'targeted',
        reason: 'ownership-proximity',
        targetActorIds: ownershipTargets.slice(0, this.maxTargetActorsPerEvent),
        entityType: event.entityType,
        entityId: event.entityId,
      };
    }

    if (event.eventType === 'trading.first_trade_completed') {
      const payload = event.payload || {};
      const actors = [payload.initiatorUserId, payload.counterpartyUserId]
        .filter((value): value is string => typeof value === 'string' && value.length > 0)
        .slice(0, 2);

      if (actors.length > 0) {
        return {
          mode: 'targeted',
          reason: 'trade-counterparty',
          targetActorIds: Array.from(new Set(actors)),
          entityType: event.entityType,
          entityId: event.entityId,
        };
      }
    }

    return {
      mode: 'global',
      reason: 'ecosystem-discovery',
      entityType: event.entityType,
      entityId: event.entityId,
    };
  }

  private async resolveOwnershipTargets(event: SocialEventEnvelope): Promise<string[]> {
    if (event.entityType === 'collection') {
      const [owners, watchers] = await Promise.all([
        this.prisma.userCollection.findMany({
          where: { CollectionId: event.entityId },
          select: { UserId: true },
          take: this.maxTargetActorsPerEvent,
        }),
        this.prisma.wishlist.findMany({
          where: { TargetType: 'COLLECTION', TargetId: event.entityId },
          select: { ActorId: true },
          take: this.maxTargetActorsPerEvent,
        }),
      ]);

      return this.uniqueActorIds([
        ...owners.map((row) => row.UserId),
        ...watchers.map((row) => row.ActorId),
      ]);
    }

    if (event.entityType === 'item') {
      const [owners, watchers] = await Promise.all([
        this.prisma.userItem.findMany({
          where: { ItemId: event.entityId },
          select: { UserId: true },
          take: this.maxTargetActorsPerEvent,
        }),
        this.prisma.wishlist.findMany({
          where: { TargetType: 'ITEM', TargetId: event.entityId },
          select: { ActorId: true },
          take: this.maxTargetActorsPerEvent,
        }),
      ]);

      return this.uniqueActorIds([
        ...owners.map((row) => row.UserId),
        ...watchers.map((row) => row.ActorId),
      ]);
    }

    if (event.entityType === 'itemVersion') {
      const [owners, watchers] = await Promise.all([
        this.prisma.userItemVersion.findMany({
          where: { ItemVersionId: event.entityId },
          select: { UserId: true },
          take: this.maxTargetActorsPerEvent,
        }),
        this.prisma.wishlist.findMany({
          where: { TargetType: 'ITEM_VERSION', TargetId: event.entityId },
          select: { ActorId: true },
          take: this.maxTargetActorsPerEvent,
        }),
      ]);

      return this.uniqueActorIds([
        ...owners.map((row) => row.UserId),
        ...watchers.map((row) => row.ActorId),
      ]);
    }

    return [];
  }

  private resolvePublishTargets(audienceHint: {
    mode: 'global' | 'targeted';
    targetActorIds?: string[];
  }): {
    targetActorIds: string[];
  } {
    if (audienceHint.mode !== 'targeted' || !audienceHint.targetActorIds?.length) {
      return { targetActorIds: [] };
    }
    return { targetActorIds: this.uniqueActorIds(audienceHint.targetActorIds) };
  }

  private uniqueActorIds(ids: Array<string | null | undefined>): string[] {
    return Array.from(new Set(ids.filter((id): id is string => typeof id === 'string' && id.length > 0)));
  }

  private computeRankingSeedScore(
    event: SocialEventEnvelope,
    distributionBucket: 'relevance' | 'adjacent' | 'exploration',
  ): number {
    const priorityBoost: Record<SocialEventEnvelope['priority'], number> = {
      P0: 0.2,
      P1: 0.12,
      P2: 0.05,
      P3: 0,
    };
    const bucketWeight: Record<'relevance' | 'adjacent' | 'exploration', number> = {
      relevance: 0.7,
      adjacent: 0.5,
      exploration: 0.3,
    };
    const confidence = Math.max(0, Math.min(1, event.confidenceScore || 0));
    const raw = confidence * bucketWeight[distributionBucket] + priorityBoost[event.priority];
    return Number(Math.max(0, Math.min(1, raw)).toFixed(4));
  }

  private dedupeByKey(events: SocialEventEnvelope[]): SocialEventEnvelope[] {
    const map = new Map<string, SocialEventEnvelope>();
    for (const event of events) {
      const key = event.dedupeKey || event.eventId;
      if (!key) continue;
      if (!map.has(key)) map.set(key, event);
    }
    return Array.from(map.values());
  }

  private async collectCandidates(limit: number): Promise<SocialEventEnvelope[]> {
    const boundedLimit = Math.max(1, Math.min(limit, 500));
    const since = new Date(Date.now() - this.defaultScanWindowMs);
    const unit = Math.max(1, Math.floor(boundedLimit / 6));

    const [
      wikiCandidates,
      tradingCandidates,
      tradingMilestoneCandidate,
      marketCandidates,
      communityCandidates,
      governanceCandidates,
    ] = await Promise.all([
      this.collectWikiApprovalCandidates(since, unit * 2),
      this.collectTradingCompletionCandidates(since, unit),
      this.collectTradingMilestoneCandidate(since),
      this.collectMarketCandidates(since, unit * 2),
      this.collectCommunityCandidates(since, unit * 2),
      this.collectGovernanceCorrectionCandidates(since, unit),
    ]);

    const merged = [
      ...wikiCandidates,
      ...tradingCandidates,
      ...marketCandidates,
      ...communityCandidates,
      ...governanceCandidates,
      ...(tradingMilestoneCandidate ? [tradingMilestoneCandidate] : []),
    ];

    return merged
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      .slice(0, boundedLimit);
  }

  private async collectWikiApprovalCandidates(since: Date, limit: number): Promise<SocialEventEnvelope[]> {
    const [publishers, tags, collections, items, versions] = await Promise.all([
      this.prisma.publisher.findMany({
        where: { suggestionStatus: 'APPROVED', approvedAt: { gte: since } },
        orderBy: { approvedAt: 'desc' },
        take: limit,
        select: { id: true, approvedAt: true, name: true, slug: true },
      }),
      this.prisma.collectionTag.findMany({
        where: { suggestionStatus: 'APPROVED', approvedAt: { gte: since } },
        orderBy: { approvedAt: 'desc' },
        take: limit,
        select: { id: true, approvedAt: true, name: true, slug: true },
      }),
      this.prisma.collection.findMany({
        where: { suggestionStatus: 'APPROVED', approvedAt: { gte: since } },
        orderBy: { approvedAt: 'desc' },
        take: limit,
        select: { id: true, approvedAt: true, name: true, slug: true, collectionTagId: true, publisherId: true },
      }),
      this.prisma.item.findMany({
        where: { suggestionStatus: 'APPROVED', approvedAt: { gte: since } },
        orderBy: { approvedAt: 'desc' },
        take: limit,
        select: { id: true, approvedAt: true, name: true, slug: true, collectionId: true, number: true },
      }),
      this.prisma.itemVersion.findMany({
        where: { suggestionStatus: 'APPROVED', approvedAt: { gte: since } },
        orderBy: { approvedAt: 'desc' },
        take: limit,
        select: { id: true, approvedAt: true, versionName: true, versionCode: true, itemId: true, rarity: true },
      }),
    ]);

    const events: SocialEventEnvelope[] = [];

    for (const row of publishers) {
      events.push({
        eventId: `wiki:publisher:${row.id}:${row.approvedAt?.toISOString() || 'na'}`,
        eventType: 'governance.wiki_entity_approved',
        sourceDomain: 'wiki',
        entityType: 'publisher',
        entityId: row.id,
        occurredAt: (row.approvedAt || since).toISOString(),
        priority: 'P1',
        confidenceScore: 1,
        dedupeKey: `wiki:publisher:approved:${row.id}`,
        payload: {
          name: row.name,
          slug: row.slug,
        },
      });
    }

    for (const row of tags) {
      events.push({
        eventId: `wiki:tag:${row.id}:${row.approvedAt?.toISOString() || 'na'}`,
        eventType: 'governance.wiki_entity_approved',
        sourceDomain: 'wiki',
        entityType: 'collectionTag',
        entityId: row.id,
        occurredAt: (row.approvedAt || since).toISOString(),
        priority: 'P1',
        confidenceScore: 1,
        dedupeKey: `wiki:tag:approved:${row.id}`,
        payload: {
          name: row.name,
          slug: row.slug,
        },
      });
    }

    for (const row of collections) {
      events.push({
        eventId: `wiki:collection:${row.id}:${row.approvedAt?.toISOString() || 'na'}`,
        eventType: 'governance.wiki_entity_approved',
        sourceDomain: 'wiki',
        entityType: 'collection',
        entityId: row.id,
        occurredAt: (row.approvedAt || since).toISOString(),
        priority: 'P1',
        confidenceScore: 1,
        dedupeKey: `wiki:collection:approved:${row.id}`,
        payload: {
          name: row.name,
          slug: row.slug,
          collectionTagId: row.collectionTagId,
          publisherId: row.publisherId,
        },
      });
    }

    for (const row of items) {
      events.push({
        eventId: `wiki:item:${row.id}:${row.approvedAt?.toISOString() || 'na'}`,
        eventType: 'governance.wiki_entity_approved',
        sourceDomain: 'wiki',
        entityType: 'item',
        entityId: row.id,
        occurredAt: (row.approvedAt || since).toISOString(),
        priority: 'P1',
        confidenceScore: 1,
        dedupeKey: `wiki:item:approved:${row.id}`,
        payload: {
          name: row.name,
          slug: row.slug,
          collectionId: row.collectionId,
          number: row.number,
        },
      });
    }

    for (const row of versions) {
      events.push({
        eventId: `wiki:itemVersion:${row.id}:${row.approvedAt?.toISOString() || 'na'}`,
        eventType: 'catalog.new_variant_validated',
        sourceDomain: 'wiki',
        entityType: 'itemVersion',
        entityId: row.id,
        occurredAt: (row.approvedAt || since).toISOString(),
        priority: 'P0',
        confidenceScore: 1,
        dedupeKey: `wiki:itemVersion:approved:${row.id}`,
        payload: {
          versionName: row.versionName,
          versionCode: row.versionCode,
          itemId: row.itemId,
          rarity: row.rarity,
        },
      });
    }

    return events.slice(0, Math.max(1, limit * 3));
  }

  private async collectTradingCompletionCandidates(since: Date, limit: number): Promise<SocialEventEnvelope[]> {
    const rows = await this.prisma.tradingTransaction.findMany({
      where: {
        Status: 'COMPLETED',
        CompletedAt: { gte: since },
      },
      orderBy: { CompletedAt: 'desc' },
      take: Math.max(1, limit),
      select: {
        Id: true,
        Type: true,
        OfferId: true,
        CompletedAt: true,
        InitiatorUserId: true,
        CounterpartyUserId: true,
      },
    });

    return rows.map((row) => ({
      eventId: `trading:transaction:${row.Id}`,
      eventType: 'trading.first_trade_completed',
      sourceDomain: 'trading',
      entityType: 'trade',
      entityId: row.Id,
      occurredAt: (row.CompletedAt || since).toISOString(),
      priority: 'P1',
      confidenceScore: 0.98,
      dedupeKey: `trading:transaction:completed:${row.Id}`,
      payload: {
        transactionId: row.Id,
        offerId: row.OfferId,
        offerType: row.Type,
        initiatorUserId: row.InitiatorUserId,
        counterpartyUserId: row.CounterpartyUserId,
      },
    }));
  }

  private async collectTradingMilestoneCandidate(since: Date): Promise<SocialEventEnvelope | null> {
    const completedLast24h = await this.prisma.tradingTransaction.count({
      where: {
        Status: 'COMPLETED',
        CompletedAt: { gte: since },
      },
    });

    const milestoneSteps = [25, 50, 100, 250, 500];
    const hit = milestoneSteps
      .filter((step) => completedLast24h >= step)
      .sort((a, b) => b - a)[0];

    if (!hit) return null;

    const bucket = since.toISOString().slice(0, 13);
    return {
      eventId: `trading:milestone:${bucket}:${hit}`,
      eventType: 'trading.trade_volume_milestone',
      sourceDomain: 'trading',
      entityType: 'system',
      entityId: 'trading-global',
      occurredAt: new Date().toISOString(),
      priority: 'P1',
      confidenceScore: 1,
      dedupeKey: `trading:volume-milestone:${bucket}:${hit}`,
      payload: {
        completedTradesInWindow: completedLast24h,
        window: 'last_6h',
        milestone: hit,
      },
    };
  }

  private async collectMarketCandidates(since: Date, limit: number): Promise<SocialEventEnvelope[]> {
    const baselineSince = new Date(since.getTime() - this.marketBaselineWindowMs);

    const [itemEvents, itemVersionEvents, collectionEvents] = await Promise.all([
      this.collectMarketItemCandidates(since, baselineSince),
      this.collectMarketItemVersionCandidates(since, baselineSince),
      this.collectMarketCollectionCandidates(since, baselineSince),
    ]);

    return [...itemEvents, ...itemVersionEvents, ...collectionEvents]
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      .slice(0, Math.max(1, limit * 3));
  }

  private async collectMarketItemCandidates(since: Date, baselineSince: Date): Promise<SocialEventEnvelope[]> {
    const recentRows = await this.prisma.userItem.findMany({
      where: {
        Status: OwnershipStatus.Active,
        CurrentEstimatedValue: { not: null },
        UpdatedAt: { gte: since },
      },
      select: {
        ItemId: true,
        CurrentEstimatedValue: true,
        UpdatedAt: true,
      },
      orderBy: { UpdatedAt: 'desc' },
      take: 5000,
    });

    const recentStats = this.buildStatsByEntity(recentRows.map((row) => ({
      entityId: row.ItemId,
      value: this.toNumber(row.CurrentEstimatedValue),
      occurredAt: row.UpdatedAt,
    })));
    const itemIds = Array.from(recentStats.keys());
    if (itemIds.length === 0) return [];

    const [baselineRows, items] = await Promise.all([
      this.prisma.userItem.findMany({
        where: {
          Status: OwnershipStatus.Active,
          ItemId: { in: itemIds },
          CurrentEstimatedValue: { not: null },
          UpdatedAt: { gte: baselineSince, lt: since },
        },
        select: {
          ItemId: true,
          CurrentEstimatedValue: true,
          UpdatedAt: true,
        },
        take: 30000,
      }),
      this.prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: {
          id: true,
          name: true,
          slug: true,
          marketPriceCount: true,
        },
      }),
    ]);

    const baselineStats = this.buildStatsByEntity(baselineRows.map((row) => ({
      entityId: row.ItemId,
      value: this.toNumber(row.CurrentEstimatedValue),
      occurredAt: row.UpdatedAt,
    })));

    const events: SocialEventEnvelope[] = [];
    for (const item of items) {
      const recent = recentStats.get(item.id);
      if (!recent) continue;
      const baseline = baselineStats.get(item.id);

      events.push(...this.resolveMarketEvents({
        entityType: 'item',
        entityId: item.id,
        entityName: item.name,
        slug: item.slug,
        marketPriceCount: item.marketPriceCount,
        recent,
        baseline,
      }));
    }

    return events;
  }

  private async collectMarketItemVersionCandidates(since: Date, baselineSince: Date): Promise<SocialEventEnvelope[]> {
    const recentRows = await this.prisma.userItemVersion.findMany({
      where: {
        Status: OwnershipStatus.Active,
        CurrentEstimatedValue: { not: null },
        UpdatedAt: { gte: since },
      },
      select: {
        ItemVersionId: true,
        CurrentEstimatedValue: true,
        UpdatedAt: true,
      },
      orderBy: { UpdatedAt: 'desc' },
      take: 5000,
    });

    const recentStats = this.buildStatsByEntity(recentRows.map((row) => ({
      entityId: row.ItemVersionId,
      value: this.toNumber(row.CurrentEstimatedValue),
      occurredAt: row.UpdatedAt,
    })));
    const entityIds = Array.from(recentStats.keys());
    if (entityIds.length === 0) return [];

    const [baselineRows, versions] = await Promise.all([
      this.prisma.userItemVersion.findMany({
        where: {
          Status: OwnershipStatus.Active,
          ItemVersionId: { in: entityIds },
          CurrentEstimatedValue: { not: null },
          UpdatedAt: { gte: baselineSince, lt: since },
        },
        select: {
          ItemVersionId: true,
          CurrentEstimatedValue: true,
          UpdatedAt: true,
        },
        take: 30000,
      }),
      this.prisma.itemVersion.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          versionName: true,
          versionCode: true,
          marketPriceCount: true,
        },
      }),
    ]);

    const baselineStats = this.buildStatsByEntity(baselineRows.map((row) => ({
      entityId: row.ItemVersionId,
      value: this.toNumber(row.CurrentEstimatedValue),
      occurredAt: row.UpdatedAt,
    })));

    const events: SocialEventEnvelope[] = [];
    for (const version of versions) {
      const recent = recentStats.get(version.id);
      if (!recent) continue;
      const baseline = baselineStats.get(version.id);

      events.push(...this.resolveMarketEvents({
        entityType: 'itemVersion',
        entityId: version.id,
        entityName: version.versionName,
        slug: version.versionCode,
        marketPriceCount: version.marketPriceCount,
        recent,
        baseline,
      }));
    }

    return events;
  }

  private async collectMarketCollectionCandidates(since: Date, baselineSince: Date): Promise<SocialEventEnvelope[]> {
    const recentRows = await this.prisma.userCollection.findMany({
      where: {
        Status: OwnershipStatus.Active,
        CurrentEstimatedValue: { not: null },
        UpdatedAt: { gte: since },
      },
      select: {
        CollectionId: true,
        CurrentEstimatedValue: true,
        UpdatedAt: true,
      },
      orderBy: { UpdatedAt: 'desc' },
      take: 5000,
    });

    const recentStats = this.buildStatsByEntity(recentRows.map((row) => ({
      entityId: row.CollectionId,
      value: this.toNumber(row.CurrentEstimatedValue),
      occurredAt: row.UpdatedAt,
    })));
    const entityIds = Array.from(recentStats.keys());
    if (entityIds.length === 0) return [];

    const [baselineRows, collections] = await Promise.all([
      this.prisma.userCollection.findMany({
        where: {
          Status: OwnershipStatus.Active,
          CollectionId: { in: entityIds },
          CurrentEstimatedValue: { not: null },
          UpdatedAt: { gte: baselineSince, lt: since },
        },
        select: {
          CollectionId: true,
          CurrentEstimatedValue: true,
          UpdatedAt: true,
        },
        take: 30000,
      }),
      this.prisma.collection.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          name: true,
          slug: true,
          marketPriceCount: true,
        },
      }),
    ]);

    const baselineStats = this.buildStatsByEntity(baselineRows.map((row) => ({
      entityId: row.CollectionId,
      value: this.toNumber(row.CurrentEstimatedValue),
      occurredAt: row.UpdatedAt,
    })));

    const events: SocialEventEnvelope[] = [];
    for (const collection of collections) {
      const recent = recentStats.get(collection.id);
      if (!recent) continue;
      const baseline = baselineStats.get(collection.id);

      events.push(...this.resolveMarketEvents({
        entityType: 'collection',
        entityId: collection.id,
        entityName: collection.name,
        slug: collection.slug,
        marketPriceCount: collection.marketPriceCount,
        recent,
        baseline,
      }));
    }

    return events;
  }

  private resolveMarketEvents(input: {
    entityType: 'item' | 'itemVersion' | 'collection';
    entityId: string;
    entityName: string;
    slug: string | null;
    marketPriceCount: number;
    recent: WindowStats;
    baseline?: WindowStats;
  }): SocialEventEnvelope[] {
    const events: SocialEventEnvelope[] = [];
    const dayBucket = this.isoBucket(input.recent.lastSeen, 'day');
    const hourBucket = this.isoBucket(input.recent.lastSeen, 'hour');

    if (input.marketPriceCount === 1 && input.recent.count > 0) {
      events.push({
        eventId: `market:first-sale:${input.entityType}:${input.entityId}:${dayBucket}`,
        eventType: 'market.first_sale_recorded',
        sourceDomain: 'market',
        entityType: input.entityType,
        entityId: input.entityId,
        occurredAt: input.recent.lastSeen.toISOString(),
        priority: 'P0',
        confidenceScore: 1,
        dedupeKey: `market:first-sale:${input.entityType}:${input.entityId}`,
        payload: {
          name: input.entityName,
          slug: input.slug,
          marketPriceCount: input.marketPriceCount,
          price: Number(input.recent.avg.toFixed(2)),
        },
      });
    }

    if (input.baseline && input.recent.count >= 2 && input.baseline.count >= 3) {
      const athDelta = input.recent.max - input.baseline.max;
      if (input.baseline.max > 0 && athDelta / input.baseline.max >= this.athThresholdRatio) {
        const athRatio = athDelta / input.baseline.max;
        events.push({
          eventId: `market:ath:${input.entityType}:${input.entityId}:${dayBucket}`,
          eventType: 'market.ath_price',
          sourceDomain: 'market',
          entityType: input.entityType,
          entityId: input.entityId,
          occurredAt: input.recent.lastSeen.toISOString(),
          priority: athRatio >= 0.2 ? 'P0' : 'P1',
          confidenceScore: this.resolveMarketConfidence(input.recent, input.baseline),
          dedupeKey: `market:ath:${input.entityType}:${input.entityId}:${dayBucket}`,
          payload: {
            name: input.entityName,
            slug: input.slug,
            previousHigh: Number(input.baseline.max.toFixed(2)),
            newHigh: Number(input.recent.max.toFixed(2)),
            deltaRatio: Number(athRatio.toFixed(4)),
          },
        });
      }

      const atlDelta = input.baseline.min - input.recent.min;
      if (input.baseline.min > 0 && atlDelta / input.baseline.min >= this.atlThresholdRatio) {
        const atlRatio = atlDelta / input.baseline.min;
        events.push({
          eventId: `market:atl:${input.entityType}:${input.entityId}:${dayBucket}`,
          eventType: 'market.atl_price',
          sourceDomain: 'market',
          entityType: input.entityType,
          entityId: input.entityId,
          occurredAt: input.recent.lastSeen.toISOString(),
          priority: atlRatio >= 0.2 ? 'P0' : 'P1',
          confidenceScore: this.resolveMarketConfidence(input.recent, input.baseline),
          dedupeKey: `market:atl:${input.entityType}:${input.entityId}:${dayBucket}`,
          payload: {
            name: input.entityName,
            slug: input.slug,
            previousLow: Number(input.baseline.min.toFixed(2)),
            newLow: Number(input.recent.min.toFixed(2)),
            deltaRatio: Number(atlRatio.toFixed(4)),
          },
        });
      }

      if (input.baseline.avg > 0) {
        const ratio = Math.abs((input.recent.avg - input.baseline.avg) / input.baseline.avg);
        if (ratio >= this.priceSpikeThresholdRatio) {
          events.push({
            eventId: `market:spike:${input.entityType}:${input.entityId}:${hourBucket}`,
            eventType: 'market.price_spike',
            sourceDomain: 'market',
            entityType: input.entityType,
            entityId: input.entityId,
            occurredAt: input.recent.lastSeen.toISOString(),
            priority: ratio >= 0.5 ? 'P0' : ratio >= 0.3 ? 'P1' : 'P2',
            confidenceScore: this.resolveMarketConfidence(input.recent, input.baseline),
            dedupeKey: `market:spike:${input.entityType}:${input.entityId}:${hourBucket}`,
            payload: {
              name: input.entityName,
              slug: input.slug,
              baselineAvg: Number(input.baseline.avg.toFixed(2)),
              recentAvg: Number(input.recent.avg.toFixed(2)),
              deltaRatio: Number(ratio.toFixed(4)),
            },
          });
        }
      }
    }

    return events;
  }

  private resolveMarketConfidence(recent: WindowStats, baseline: WindowStats): number {
    const sampleSize = recent.count + baseline.count;
    return Number(Math.max(0.5, Math.min(1, sampleSize / 12)).toFixed(4));
  }

  private async collectCommunityCandidates(since: Date, limit: number): Promise<SocialEventEnvelope[]> {
    const [items, versions, collections] = await Promise.all([
      this.collectCommunityItemCandidates(since),
      this.collectCommunityItemVersionCandidates(since),
      this.collectCommunityCollectionCandidates(since),
    ]);

    return [...items, ...versions, ...collections]
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      .slice(0, Math.max(1, limit * 4));
  }

  private async collectCommunityItemCandidates(since: Date): Promise<SocialEventEnvelope[]> {
    const recentCreated = await this.prisma.userItem.findMany({
      where: {
        Status: OwnershipStatus.Active,
        CreatedAt: { gte: since },
      },
      select: {
        ItemId: true,
        UserId: true,
        CreatedAt: true,
      },
      orderBy: { CreatedAt: 'desc' },
      take: 4000,
    });

    const itemIds = Array.from(new Set(recentCreated.map((row) => row.ItemId)));
    if (!itemIds.length) return [];

    const [allActive, items] = await Promise.all([
      this.prisma.userItem.findMany({
        where: {
          Status: OwnershipStatus.Active,
          ItemId: { in: itemIds },
        },
        select: {
          ItemId: true,
          UserId: true,
        },
        take: 40000,
      }),
      this.prisma.item.findMany({
        where: { id: { in: itemIds } },
        select: {
          id: true,
          name: true,
          slug: true,
        },
      }),
    ]);

    return this.buildCommunityEvents({
      entityType: 'item',
      since,
      entities: items.map((row) => ({ id: row.id, name: row.name, slug: row.slug })),
      recentRows: recentCreated.map((row) => ({ entityId: row.ItemId, actorId: row.UserId, at: row.CreatedAt })),
      activeRows: allActive.map((row) => ({ entityId: row.ItemId, actorId: row.UserId })),
    });
  }

  private async collectCommunityItemVersionCandidates(since: Date): Promise<SocialEventEnvelope[]> {
    const recentCreated = await this.prisma.userItemVersion.findMany({
      where: {
        Status: OwnershipStatus.Active,
        CreatedAt: { gte: since },
      },
      select: {
        ItemVersionId: true,
        UserId: true,
        CreatedAt: true,
      },
      orderBy: { CreatedAt: 'desc' },
      take: 4000,
    });

    const entityIds = Array.from(new Set(recentCreated.map((row) => row.ItemVersionId)));
    if (!entityIds.length) return [];

    const [allActive, versions] = await Promise.all([
      this.prisma.userItemVersion.findMany({
        where: {
          Status: OwnershipStatus.Active,
          ItemVersionId: { in: entityIds },
        },
        select: {
          ItemVersionId: true,
          UserId: true,
        },
        take: 40000,
      }),
      this.prisma.itemVersion.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          versionName: true,
          versionCode: true,
        },
      }),
    ]);

    return this.buildCommunityEvents({
      entityType: 'itemVersion',
      since,
      entities: versions.map((row) => ({ id: row.id, name: row.versionName, slug: row.versionCode })),
      recentRows: recentCreated.map((row) => ({ entityId: row.ItemVersionId, actorId: row.UserId, at: row.CreatedAt })),
      activeRows: allActive.map((row) => ({ entityId: row.ItemVersionId, actorId: row.UserId })),
    });
  }

  private async collectCommunityCollectionCandidates(since: Date): Promise<SocialEventEnvelope[]> {
    const recentCreated = await this.prisma.userCollection.findMany({
      where: {
        Status: OwnershipStatus.Active,
        CreatedAt: { gte: since },
      },
      select: {
        CollectionId: true,
        UserId: true,
        CreatedAt: true,
      },
      orderBy: { CreatedAt: 'desc' },
      take: 4000,
    });

    const entityIds = Array.from(new Set(recentCreated.map((row) => row.CollectionId)));
    if (!entityIds.length) return [];

    const [allActive, collections] = await Promise.all([
      this.prisma.userCollection.findMany({
        where: {
          Status: OwnershipStatus.Active,
          CollectionId: { in: entityIds },
        },
        select: {
          CollectionId: true,
          UserId: true,
        },
        take: 40000,
      }),
      this.prisma.collection.findMany({
        where: { id: { in: entityIds } },
        select: {
          id: true,
          name: true,
          slug: true,
        },
      }),
    ]);

    return this.buildCommunityEvents({
      entityType: 'collection',
      since,
      entities: collections.map((row) => ({ id: row.id, name: row.name, slug: row.slug })),
      recentRows: recentCreated.map((row) => ({ entityId: row.CollectionId, actorId: row.UserId, at: row.CreatedAt })),
      activeRows: allActive.map((row) => ({ entityId: row.CollectionId, actorId: row.UserId })),
    });
  }

  private buildCommunityEvents(input: {
    entityType: 'item' | 'itemVersion' | 'collection';
    since: Date;
    entities: Array<{ id: string; name: string; slug: string | null }>;
    recentRows: Array<{ entityId: string; actorId: string; at: Date }>;
    activeRows: Array<{ entityId: string; actorId: string }>;
  }): SocialEventEnvelope[] {
    const events: SocialEventEnvelope[] = [];
    const activeCopies = new Map<string, number>();
    const activeHolders = new Map<string, Set<string>>();
    const recentHolders = new Map<string, Set<string>>();
    const recentLastAt = new Map<string, Date>();

    for (const row of input.activeRows) {
      activeCopies.set(row.entityId, (activeCopies.get(row.entityId) || 0) + 1);
      const holderSet = activeHolders.get(row.entityId) || new Set<string>();
      holderSet.add(row.actorId);
      activeHolders.set(row.entityId, holderSet);
    }

    for (const row of input.recentRows) {
      const holderSet = recentHolders.get(row.entityId) || new Set<string>();
      holderSet.add(row.actorId);
      recentHolders.set(row.entityId, holderSet);

      const prev = recentLastAt.get(row.entityId);
      if (!prev || row.at > prev) {
        recentLastAt.set(row.entityId, row.at);
      }
    }

    for (const entity of input.entities) {
      const totalCopies = activeCopies.get(entity.id) || 0;
      const holdersCount = activeHolders.get(entity.id)?.size || 0;
      const recentNewHolders = recentHolders.get(entity.id)?.size || 0;
      const occurredAt = (recentLastAt.get(entity.id) || input.since).toISOString();
      const dayBucket = this.isoBucket(recentLastAt.get(entity.id) || input.since, 'day');

      if (totalCopies === 1 && recentHolders.has(entity.id)) {
        events.push({
          eventId: `community:first-copy:${input.entityType}:${entity.id}:${dayBucket}`,
          eventType: 'community.first_copy_found',
          sourceDomain: 'inventory',
          entityType: input.entityType,
          entityId: entity.id,
          occurredAt,
          priority: 'P0',
          confidenceScore: 1,
          dedupeKey: `community:first-copy:${input.entityType}:${entity.id}`,
          payload: {
            name: entity.name,
            slug: entity.slug,
            copies: totalCopies,
            holders: holdersCount,
          },
        });
      }

      const milestone = this.resolveCrossedMilestone(holdersCount, recentNewHolders);
      if (milestone) {
        events.push({
          eventId: `community:holders:${input.entityType}:${entity.id}:${milestone}:${dayBucket}`,
          eventType: 'community.holders_milestone',
          sourceDomain: 'inventory',
          entityType: input.entityType,
          entityId: entity.id,
          occurredAt,
          priority: milestone >= 100 ? 'P1' : 'P2',
          confidenceScore: Number(Math.max(0.75, Math.min(1, holdersCount / (milestone + 4))).toFixed(4)),
          dedupeKey: `community:holders:${input.entityType}:${entity.id}:${milestone}`,
          payload: {
            name: entity.name,
            slug: entity.slug,
            holders: holdersCount,
            milestone,
            newHoldersInWindow: recentNewHolders,
          },
        });
      }
    }

    return events;
  }

  private resolveCrossedMilestone(current: number, recentDelta: number): number | null {
    if (current <= 0 || recentDelta <= 0) return null;
    const previous = Math.max(0, current - recentDelta);
    const hit = this.holdersMilestones
      .filter((step) => current >= step && previous < step)
      .sort((a, b) => b - a)[0];
    return hit || null;
  }

  private async collectGovernanceCorrectionCandidates(since: Date, limit: number): Promise<SocialEventEnvelope[]> {
    const rows = await this.prisma.auditLog.findMany({
      where: {
        createdAt: { gte: since },
        action: 'GOVERNANCE_CHANGE_APPLIED',
      },
      orderBy: { createdAt: 'desc' },
      take: Math.max(1, limit * 6),
      select: {
        id: true,
        entityId: true,
        metadata: true,
        createdAt: true,
      },
    });

    const events: SocialEventEnvelope[] = [];
    for (const row of rows) {
      const metadata = this.asObject(row.metadata);
      const details = this.asObject(metadata.details);

      const fieldName = this.asString(details.fieldName)?.trim();
      if (!fieldName) continue;

      const rawEntityType = this.asString(details.entityType);
      const mappedEntityType = this.mapGovernanceEntityTypeToSocialEntityType(rawEntityType);
      if (!mappedEntityType) continue;

      const entityId = this.asString(details.entityId) || this.asString(row.entityId);
      if (!entityId) continue;

      const loweredField = fieldName.toLowerCase();
      const eventType = loweredField.includes('rarity')
        ? 'catalog.rarity_reclassified'
        : 'governance.metadata_corrected';

      const bucket = this.isoBucket(row.createdAt, 'day');
      events.push({
        eventId: `governance:change:${eventType}:${mappedEntityType}:${entityId}:${fieldName}:${bucket}`,
        eventType,
        sourceDomain: 'governance',
        entityType: mappedEntityType,
        entityId,
        occurredAt: row.createdAt.toISOString(),
        priority: eventType === 'catalog.rarity_reclassified' ? 'P1' : 'P2',
        confidenceScore: 0.95,
        dedupeKey: `governance:change:${eventType}:${mappedEntityType}:${entityId}:${fieldName}:${bucket}`,
        payload: {
          fieldName,
          oldValue: details.oldValue ?? null,
          newValue: details.newValue ?? null,
          auditLogId: row.id,
        },
      });
    }

    return events
      .sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt))
      .slice(0, Math.max(1, limit * 2));
  }

  private buildStatsByEntity(rows: Array<{ entityId: string; value: number | null; occurredAt: Date }>): Map<string, WindowStats> {
    const stats = new Map<string, { sum: number; count: number; min: number; max: number; lastSeen: Date }>();

    for (const row of rows) {
      if (row.value === null || Number.isNaN(row.value)) continue;
      const state = stats.get(row.entityId) || {
        sum: 0,
        count: 0,
        min: Number.POSITIVE_INFINITY,
        max: Number.NEGATIVE_INFINITY,
        lastSeen: row.occurredAt,
      };
      state.sum += row.value;
      state.count += 1;
      state.min = Math.min(state.min, row.value);
      state.max = Math.max(state.max, row.value);
      if (row.occurredAt > state.lastSeen) {
        state.lastSeen = row.occurredAt;
      }
      stats.set(row.entityId, state);
    }

    const finalized = new Map<string, WindowStats>();
    for (const [entityId, state] of stats.entries()) {
      if (state.count <= 0) continue;
      finalized.set(entityId, {
        count: state.count,
        avg: state.sum / state.count,
        min: state.min,
        max: state.max,
        lastSeen: state.lastSeen,
      });
    }

    return finalized;
  }

  private mapGovernanceEntityTypeToSocialEntityType(raw: string | null): SocialEventEnvelope['entityType'] | null {
    if (!raw) return null;
    const normalized = raw.trim().toUpperCase();
    if (normalized === 'ITEM') return 'item';
    if (normalized === 'ITEM_VERSION') return 'itemVersion';
    if (normalized === 'COLLECTION') return 'collection';
    if (normalized === 'PUBLISHER') return 'publisher';
    if (normalized === 'COLLECTION_TAG') return 'collectionTag';
    return null;
  }

  private asObject(value: unknown): Record<string, unknown> {
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return value as Record<string, unknown>;
  }

  private asString(value: unknown): string | null {
    if (typeof value !== 'string') return null;
    const normalized = value.trim();
    return normalized.length > 0 ? normalized : null;
  }

  private inferSourceDomain(templateKey: string, eventId: string): string {
    const eventPrefix = eventId.split(':')[0] || '';
    if (eventPrefix) return eventPrefix;

    const templatePrefix = templateKey.split('.')[0] || '';
    if (templatePrefix) return templatePrefix;

    return 'unknown';
  }

  private toNumber(value: Prisma.Decimal | number | null | undefined): number | null {
    if (value === null || value === undefined) return null;
    if (typeof value === 'number') return Number.isFinite(value) ? value : null;
    const parsed = Number(value.toString());
    return Number.isFinite(parsed) ? parsed : null;
  }

  private isoBucket(date: Date, granularity: 'hour' | 'day'): string {
    const iso = date.toISOString();
    if (granularity === 'day') return iso.slice(0, 10);
    return iso.slice(0, 13);
  }

  private renderEvent(event: SocialEventEnvelope): {
    title: string;
    body: string;
    imageUrl: string | null;
  } {
    const entityLabel = `${event.entityType}:${event.entityId}`;
    const titleByType: Record<string, string> = {
      'market.first_sale_recorded': 'Primera venta registrada',
      'market.ath_price': 'Nuevo maximo historico',
      'market.atl_price': 'Nuevo minimo historico',
      'market.price_spike': 'Movimiento fuerte de precio',
      'catalog.new_variant_validated': 'Nueva variante validada',
      'catalog.rarity_reclassified': 'Rareza actualizada',
      'community.first_copy_found': 'Primera copia detectada',
      'community.holders_milestone': 'Hito de holders alcanzado',
      'trading.first_trade_completed': 'Primer trade completado',
      'trading.trade_volume_milestone': 'Hito de volumen de trades',
      'governance.wiki_entity_approved': 'Actualizacion de Wiki aprobada',
      'governance.metadata_corrected': 'Metadata corregida',
    };

    const title = titleByType[event.eventType] || 'Evento del ecosistema';
    const body = `Evento ${event.eventType} detectado para ${entityLabel}. Revisa los detalles y tendencias en Collexionis.`;

    return {
      title,
      body,
      imageUrl: null,
    };
  }


}
