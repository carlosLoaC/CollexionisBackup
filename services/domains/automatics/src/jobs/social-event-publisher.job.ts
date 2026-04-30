import type { SocialEventEnvelope } from '@collexionis/lib/contracts';
import { Prisma } from '@collexionis/lib/prisma-client';
import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

export interface SocialEventPublisherResult {
  scanned: number;
  published: number;
  skipped: number;
  errors: number;
}

@Injectable()
export class SocialEventPublisherJob {
  private readonly logger = new Logger(SocialEventPublisherJob.name);
  private readonly defaultScanWindowMs = 6 * 60 * 60 * 1000;
  private readonly dedupeCooldownWindowMs = 24 * 60 * 60 * 1000;
  private readonly maxTargetActorsPerEvent = 40;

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
    const half = Math.max(1, Math.floor(boundedLimit / 2));

    const [wikiCandidates, tradingCandidates, tradingMilestoneCandidate] = await Promise.all([
      this.collectWikiApprovalCandidates(since, half),
      this.collectTradingCompletionCandidates(since, boundedLimit - half),
      this.collectTradingMilestoneCandidate(since),
    ]);

    const merged = [
      ...wikiCandidates,
      ...tradingCandidates,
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
