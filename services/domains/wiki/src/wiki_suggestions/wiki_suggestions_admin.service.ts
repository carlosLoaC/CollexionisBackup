import { BadRequestException, Injectable, Logger, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import { NotificationType } from '@collexionis/lib/enums';
import { fireAndForget } from '@collexionis/lib/utils';
import { ActorMembershipRole, ActorMembershipStatus, Rol, SuggestionStatus } from '@collexionis/lib/prisma-client';
import { writeWikiAudit } from '../audit/wiki-audit.util';
import { PrismaService } from '../prisma.service';
import { evaluateSuggestionSimilarity, SimilarityMatch } from './suggestion-similarity.util';
import { wikiAdminMetrics } from './wiki-admin-metrics.util';
import {
    assertWikiSuggestionTransition,
    resolveWikiCreationStateFromSimilarity,
} from './wiki-template-state-machine.util';

export type SuggestionEntityType =
  | 'publisher'
  | 'collectionType'
  | 'collectionTag'
  | 'collection'
  | 'item'
  | 'itemVersion';

type ListParams = {
  entityType?: SuggestionEntityType;
  status?: SuggestionStatus;
  query?: string;
  page: number;
  limit: number;
};

type PurgeParams = {
  entityTypes?: SuggestionEntityType[];
  statuses?: SuggestionStatus[];
  olderThanDays?: number;
  limit?: number;
};

type SuggestionListItem = {
  entityType: SuggestionEntityType;
  id: string;
  name: string;
  suggestionStatus: SuggestionStatus;
  suggestedBy: string | null;
  approvedBy: string | null;
  approvedAt: Date | null;
  rejectionReason: string | null;
  similarityMatches: unknown;
  createdAt: Date;
  updatedAt: Date;
  payload: Record<string, unknown>;
};

@Injectable()
export class WikiSuggestionsAdminService {
  private readonly logger = new Logger(WikiSuggestionsAdminService.name);

  constructor(private readonly prisma: PrismaService) {}

  private readonly deniedAccessThreshold = Math.max(
    Number.parseInt(String(process.env.WIKI_ADMIN_DENIED_THRESHOLD || '5'), 10) || 5,
    1,
  );
  private readonly deniedAccessWindowMs = Math.max(
    Number.parseInt(String(process.env.WIKI_ADMIN_DENIED_WINDOW_MS || `${5 * 60 * 1000}`), 10) || 5 * 60 * 1000,
    1000,
  );
  private readonly deniedAccessTracker = new Map<
    string,
    {
      count: number;
      windowStart: number;
      lastAlertAt: number;
    }
  >();
  private readonly notificationsApiUrl = String(process.env.NOTIFICATIONS_API_URL || 'http://localhost:3010').trim();
  private readonly alertNotificationType = String(
    process.env.WIKI_ADMIN_ALERT_NOTIFICATION_TYPE || 'SUGGESTION_ESCALATED_SYSTEM',
  ).trim();
  private readonly alertActionUrl = String(process.env.WIKI_ADMIN_ALERT_ACTION_URL || '/wiki/admin/suggestions').trim();
  private readonly alertRecipientIds = String(process.env.WIKI_ADMIN_ALERT_RECIPIENT_IDS || '')
    .split(',')
    .map((value) => value.trim())
    .filter(Boolean);
  private readonly alertDispatchTimeoutMs = Math.max(
    Number.parseInt(String(process.env.WIKI_ADMIN_ALERT_TIMEOUT_MS || '90000'), 10) || 90_000,
    300,
  );
  private readonly alertDispatchMaxRetries = Math.max(
    Number.parseInt(String(process.env.WIKI_ADMIN_ALERT_MAX_RETRIES || '2'), 10) || 2,
    0,
  );
  private readonly alertDispatchRetryBaseMs = Math.max(
    Number.parseInt(String(process.env.WIKI_ADMIN_ALERT_RETRY_BASE_MS || '1000'), 10) || 1000,
    20,
  );
  private readonly alertCooldownMs = Math.max(
    Number.parseInt(String(process.env.WIKI_ADMIN_ALERT_COOLDOWN_MS || `${30 * 60 * 1000}`), 10) || 30 * 60 * 1000,
    5000,
  );

  async auditModerationAccessIssue(input: {
    reason:
      | 'SYSTEM_API_KEY_NOT_CONFIGURED'
      | 'INVALID_SYSTEM_KEY'
      | 'MISSING_ACTOR_ID'
      | 'INVALID_ACTOR_ID'
      | 'ACTOR_NOT_PRIVILEGED';
    actorId?: string;
    endpoint?: string;
    correlationId?: string;
    sourceIp?: string;
    userAgent?: string;
    entityType?: SuggestionEntityType;
    entityId?: string;
    metadata?: Record<string, unknown>;
  }) {
    const normalizedActorId = String(input.actorId || '').trim() || undefined;
    const normalizedSourceIp = String(input.sourceIp || '').trim() || undefined;
    const normalizedCorrelationId = String(input.correlationId || '').trim() || undefined;
    const normalizedUserAgent = String(input.userAgent || '').trim() || undefined;

    // Record metrics for denied access
    wikiAdminMetrics.recordDeniedAccess(input.reason, input.endpoint);

    await this.trackDeniedAccessBurst({
      actorId: normalizedActorId,
      sourceIp: normalizedSourceIp,
      endpoint: input.endpoint,
      reason: input.reason,
      correlationId: normalizedCorrelationId,
    });

    await writeWikiAudit(this.prisma, {
      action: 'WIKI_ADMIN_ACCESS_DENIED',
      entity: input.entityType ? `WikiSuggestion:${input.entityType}` : 'WikiSuggestion:Admin',
      entityId: input.entityId,
      actorId: normalizedActorId,
      actorType: normalizedActorId ? 'USER' : 'SYSTEM',
      metadata: {
        eventType: 'WIKI_ADMIN_ACCESS_DENIED',
        reason: input.reason,
        endpoint: input.endpoint,
        correlationId: normalizedCorrelationId,
        sourceIp: normalizedSourceIp,
        userAgent: normalizedUserAgent,
        ...(input.metadata || {}),
      },
    });
  }

  private async trackDeniedAccessBurst(input: {
    actorId?: string;
    sourceIp?: string;
    endpoint?: string;
    reason: string;
    correlationId?: string;
  }) {
    const now = Date.now();
    const principal = input.actorId || 'anonymous';
    const network = input.sourceIp || 'unknown';
    const key = `${principal}|${network}`;

    const existing = this.deniedAccessTracker.get(key);
    const shouldReset = !existing || now - existing.windowStart > this.deniedAccessWindowMs;
    const next = shouldReset
      ? { count: 1, windowStart: now, lastAlertAt: 0 }
      : { count: existing.count + 1, windowStart: existing.windowStart, lastAlertAt: existing.lastAlertAt };

    this.deniedAccessTracker.set(key, next);

    if (next.count >= this.deniedAccessThreshold && (next.lastAlertAt === 0 || now - next.lastAlertAt > this.alertCooldownMs)) {
      // Record burst alert metric
      wikiAdminMetrics.recordBurstAlert(input.sourceIp);

      await writeWikiAudit(this.prisma, {
        action: 'WIKI_ADMIN_SECURITY_ALERT',
        entity: 'WikiSuggestion:Admin',
        actorId: input.actorId,
        actorType: input.actorId ? 'USER' : 'SYSTEM',
        metadata: {
          eventType: 'WIKI_ADMIN_SECURITY_ALERT',
          alertType: 'DENIED_ACCESS_BURST',
          deniedCount: next.count,
          threshold: this.deniedAccessThreshold,
          windowMs: this.deniedAccessWindowMs,
          cooldownMs: this.alertCooldownMs,
          sourceIp: input.sourceIp || null,
          endpoint: input.endpoint,
          latestReason: input.reason,
          correlationId: input.correlationId || null,
        },
      });

      fireAndForget(
        () =>
          this.dispatchSecurityAlert({
            actorId: input.actorId,
            sourceIp: input.sourceIp,
            endpoint: input.endpoint,
            latestReason: input.reason,
            deniedCount: next.count,
            correlationId: input.correlationId,
          }),
        this.logger,
        'wiki.admin.dispatchSecurityAlert',
      );

      // Reset count after alert to require new burst reaching threshold again
      next.count = 0;
      next.lastAlertAt = now;
      this.deniedAccessTracker.set(key, next);
    }

    if (this.deniedAccessTracker.size > 5000) {
      const staleBefore = now - this.deniedAccessWindowMs * 2;
      for (const [entryKey, value] of this.deniedAccessTracker.entries()) {
        if (value.windowStart < staleBefore) {
          this.deniedAccessTracker.delete(entryKey);
        }
      }
    }
  }

  private async dispatchSecurityAlert(input: {
    actorId?: string;
    sourceIp?: string;
    endpoint?: string;
    latestReason: string;
    deniedCount: number;
    correlationId?: string;
  }) {
    const alertConfig = await this.resolveAlertDispatchConfig();
    if (alertConfig.recipientIds.length === 0 || !this.notificationsApiUrl) {
      return;
    }

    const systemKey = String(process.env.SYSTEM_API_KEY || '').trim();
    if (!systemKey) {
      await writeWikiAudit(this.prisma, {
        action: 'WIKI_ADMIN_ALERT_DISPATCH_FAILED',
        entity: 'WikiSuggestion:Admin',
        actorId: input.actorId,
        actorType: input.actorId ? 'USER' : 'SYSTEM',
        metadata: {
          eventType: 'WIKI_ADMIN_ALERT_DISPATCH_FAILED',
          reason: 'SYSTEM_API_KEY_NOT_CONFIGURED',
          recipients: this.alertRecipientIds,
        },
      });
      return;
    }

    const dispatchStartTime = Date.now();
    let dispatchSuccess = false;
    try {
      const dispatchResult = await dispatchSystemNotification(
        {
          recipientIds: alertConfig.recipientIds,
          type: alertConfig.notificationType as NotificationType,
          title: 'Wiki admin access denied burst detected',
          body: `Detected ${input.deniedCount} denied moderation attempts in window`,
          actionUrl: alertConfig.actionUrl,
          sendPush: true,
          pushData: {
            eventType: 'WIKI_ADMIN_SECURITY_ALERT',
            alertType: 'DENIED_ACCESS_BURST',
            deniedCount: input.deniedCount,
            sourceIp: input.sourceIp || null,
            endpoint: input.endpoint || null,
            latestReason: input.latestReason,
            correlationId: input.correlationId || null,
          },
        },
        {
          notificationsBaseUrl: this.notificationsApiUrl,
          systemApiKey: systemKey,
          timeoutMs: alertConfig.timeoutMs,
          maxAttempts: Math.max(1, alertConfig.maxRetries + 1),
          initialBackoffMs: alertConfig.retryBaseMs,
        },
      );

      if (!dispatchResult.ok) {
        throw new Error(dispatchResult.error || 'notification dispatch failed');
      }

      dispatchSuccess = true;
      wikiAdminMetrics.recordAlertDispatchAttempt(true, Date.now() - dispatchStartTime);

      await writeWikiAudit(this.prisma, {
        action: 'WIKI_ADMIN_ALERT_DISPATCHED',
        entity: 'WikiSuggestion:Admin',
        actorId: input.actorId,
        actorType: input.actorId ? 'USER' : 'SYSTEM',
        metadata: {
          eventType: 'WIKI_ADMIN_ALERT_DISPATCHED',
          recipientsCount: alertConfig.recipientIds.length,
          notificationType: alertConfig.notificationType,
          deniedCount: input.deniedCount,
          retries: alertConfig.maxRetries,
          dispatchDurationMs: Date.now() - dispatchStartTime,
        },
      });
    } catch (error) {
      wikiAdminMetrics.recordAlertDispatchAttempt(false, Date.now() - dispatchStartTime);

      await writeWikiAudit(this.prisma, {
        action: 'WIKI_ADMIN_ALERT_DISPATCH_FAILED',
        entity: 'WikiSuggestion:Admin',
        actorId: input.actorId,
        actorType: input.actorId ? 'USER' : 'SYSTEM',
        metadata: {
          eventType: 'WIKI_ADMIN_ALERT_DISPATCH_FAILED',
          error: error instanceof Error ? error.message : 'unknown_error',
          recipientsCount: alertConfig.recipientIds.length,
          notificationType: alertConfig.notificationType,
          deniedCount: input.deniedCount,
          retries: alertConfig.maxRetries,
          dispatchDurationMs: Date.now() - dispatchStartTime,
        },
      });
    }
  }

  private async resolveAlertDispatchConfig(): Promise<{
    recipientIds: string[];
    notificationType: string;
    actionUrl: string;
    timeoutMs: number;
    maxRetries: number;
    retryBaseMs: number;
  }> {
    const recipientsSetting = await this.readSystemSettingString('wiki.admin.alert.recipient_ids');
    const notificationTypeSetting = await this.readSystemSettingString('wiki.admin.alert.notification_type');
    const actionUrlSetting = await this.readSystemSettingString('wiki.admin.alert.action_url');
    const timeoutSetting = await this.readSystemSettingString('wiki.admin.alert.timeout_ms');
    const retriesSetting = await this.readSystemSettingString('wiki.admin.alert.max_retries');
    const retryBaseSetting = await this.readSystemSettingString('wiki.admin.alert.retry_base_ms');

    return {
      recipientIds: (recipientsSetting || this.alertRecipientIds.join(','))
        .split(',')
        .map((value) => value.trim())
        .filter(Boolean),
      notificationType: (notificationTypeSetting || this.alertNotificationType).trim() || this.alertNotificationType,
      actionUrl: (actionUrlSetting || this.alertActionUrl).trim() || this.alertActionUrl,
      timeoutMs: this.parsePositiveInt(timeoutSetting, this.alertDispatchTimeoutMs, 300),
      maxRetries: this.parsePositiveInt(retriesSetting, this.alertDispatchMaxRetries, 0),
      retryBaseMs: this.parsePositiveInt(retryBaseSetting, this.alertDispatchRetryBaseMs, 20),
    };
  }

  private async readSystemSettingString(key: string): Promise<string | undefined> {
    try {
      const systemSetting = (this.prisma as unknown as {
        systemSetting?: {
          findUnique?: (args: { where: { key: string }; select: { value: true } }) => Promise<{ value: unknown } | null>;
        };
      }).systemSetting;

      if (!systemSetting?.findUnique) {
        return undefined;
      }

      const row = await systemSetting.findUnique({
        where: { key },
        select: { value: true },
      });

      const normalized = String(row?.value ?? '').trim();
      return normalized || undefined;
    } catch {
      return undefined;
    }
  }

  private parsePositiveInt(rawValue: string | undefined, fallback: number, min: number): number {
    const parsed = Number.parseInt(String(rawValue || ''), 10);
    if (!Number.isFinite(parsed)) return fallback;
    return Math.max(parsed, min);
  }

  private async writeSuggestionAudit(input: {
    action: string;
    entityType: SuggestionEntityType;
    entityId: string;
    actorId?: string;
    metadata?: Record<string, unknown>;
  }) {
    await writeWikiAudit(this.prisma, {
      action: input.action,
      entity: `WikiSuggestion:${input.entityType}`,
      entityId: input.entityId,
      actorId: input.actorId,
      actorType: input.actorId ? 'USER' : 'SYSTEM',
      metadata: {
        eventType: input.action,
        entityType: input.entityType,
        ...(input.metadata || {}),
      },
    });
  }

  private readonly allEntityTypes: SuggestionEntityType[] = [
    'publisher',
    'collectionType',
    'collectionTag',
    'collection',
    'item',
    'itemVersion',
  ];

  async listSuggestions(params: ListParams) {
    const entityTypes = params.entityType ? [params.entityType] : this.allEntityTypes;

    const rows = await Promise.all(
      entityTypes.map((entityType) => this.fetchEntitySuggestions(entityType, params.status, params.query)),
    );

    const merged = rows.flat().sort((a, b) => {
      const ta = a.createdAt.getTime();
      const tb = b.createdAt.getTime();
      return tb - ta;
    });

    const start = (params.page - 1) * params.limit;
    const end = start + params.limit;

    return {
      total: merged.length,
      page: params.page,
      limit: params.limit,
      items: merged.slice(start, end),
    };
  }

  async getSuggestion(entityType: SuggestionEntityType, id: string) {
    const record = await this.findRawRecord(entityType, id);
    if (!record) {
      throw new NotFoundException('Suggestion not found');
    }
    return record;
  }

  async approveSuggestion(entityType: SuggestionEntityType, id: string, actorId: string) {
    await this.ensureWikiModerator(actorId, 'approve', entityType, id);
    const before = await this.findRawRecord(entityType, id);
    if (!before) throw new NotFoundException('Suggestion not found');

    assertWikiSuggestionTransition(
      before.suggestionStatus as SuggestionStatus,
      SuggestionStatus.APPROVED,
    );

    const updated = await this.updateSuggestion(entityType, id, {
      suggestionStatus: SuggestionStatus.APPROVED,
      approvedAt: new Date(),
      approvedBy: actorId,
      rejectionReason: null,
    });

    await this.writeSuggestionAudit({
      action: 'WIKI_SUGGESTION_APPROVED',
      entityType,
      entityId: id,
      actorId,
      metadata: {
        fromStatus: before.suggestionStatus,
        toStatus: SuggestionStatus.APPROVED,
        previousRejectionReason: before.rejectionReason ?? null,
      },
    });

    return updated;
  }

  async rejectSuggestion(entityType: SuggestionEntityType, id: string, actorId: string, reason: string) {
    if (!reason?.trim()) {
      throw new BadRequestException('reason is required');
    }
    await this.ensureWikiModerator(actorId, 'reject', entityType, id);
    const before = await this.findRawRecord(entityType, id);
    if (!before) throw new NotFoundException('Suggestion not found');

    assertWikiSuggestionTransition(
      before.suggestionStatus as SuggestionStatus,
      SuggestionStatus.REJECTED,
    );

    const updated = await this.updateSuggestion(entityType, id, {
      suggestionStatus: SuggestionStatus.REJECTED,
      rejectionReason: reason.trim(),
      approvedBy: actorId,
      approvedAt: new Date(),
    });

    await this.writeSuggestionAudit({
      action: 'WIKI_SUGGESTION_REJECTED',
      entityType,
      entityId: id,
      actorId,
      metadata: {
        fromStatus: before.suggestionStatus,
        toStatus: SuggestionStatus.REJECTED,
        reason: reason.trim(),
      },
    });

    return updated;
  }

  async deleteSuggestion(entityType: SuggestionEntityType, id: string, actorId: string, hardDelete = false) {
    await this.ensureWikiModerator(actorId, hardDelete ? 'delete-hard' : 'delete-soft', entityType, id);
    const before = await this.findRawRecord(entityType, id);
    if (!before) throw new NotFoundException('Suggestion not found');

    if (hardDelete) {
      const deleted = await this.hardDeleteSuggestion(entityType, id);
      await this.writeSuggestionAudit({
        action: 'WIKI_SUGGESTION_HARD_DELETED',
        entityType,
        entityId: id,
        actorId,
        metadata: {
          fromStatus: before.suggestionStatus,
          toStatus: 'DELETED',
        },
      });
      return deleted;
    }

    const updated = await this.updateSuggestion(entityType, id, {
      suggestionStatus: SuggestionStatus.REJECTED,
      rejectionReason: 'Deleted by SYSTEM moderation',
      approvedAt: new Date(),
    });

    await this.writeSuggestionAudit({
      action: 'WIKI_SUGGESTION_SOFT_DELETED',
      entityType,
      entityId: id,
      actorId,
      metadata: {
        fromStatus: before.suggestionStatus,
        toStatus: SuggestionStatus.REJECTED,
        reason: 'Deleted by SYSTEM moderation',
      },
    });

    return updated;
  }

  async purgeSuggestions(params: PurgeParams, actorId: string) {
    await this.ensureWikiModerator(actorId, 'purge');
    const statuses =
      params.statuses && params.statuses.length
        ? params.statuses
        : [SuggestionStatus.REJECTED, SuggestionStatus.MERGED];
    const olderThanDays = params.olderThanDays ?? 30;
    const cutoff = new Date(Date.now() - olderThanDays * 24 * 60 * 60 * 1000);
    const entityTypes = params.entityTypes?.length ? params.entityTypes : this.allEntityTypes;
    const globalLimit = params.limit ?? 500;

    let deleted = 0;
    const byEntity: Record<string, number> = {};

    for (const entityType of entityTypes) {
      if (deleted >= globalLimit) break;
      const available = globalLimit - deleted;
      const ids = await this.findPurgeCandidates(entityType, statuses, cutoff, available);
      let deletedForEntity = 0;

      for (const id of ids) {
        try {
          await this.hardDeleteSuggestion(entityType, id);
          deleted += 1;
          deletedForEntity += 1;
        } catch {
          // keep purging best-effort
        }
      }

      byEntity[entityType] = deletedForEntity;
    }

    await writeWikiAudit(this.prisma, {
      action: 'WIKI_SUGGESTION_PURGED',
      entity: 'WikiSuggestion:*',
      actorId,
      actorType: 'USER',
      metadata: {
        eventType: 'WIKI_SUGGESTION_PURGED',
        deleted,
        byEntity,
        statuses,
        olderThanDays,
        limit: globalLimit,
      },
    });

    return {
      deleted,
      byEntity,
      statuses,
      olderThanDays,
      limit: globalLimit,
    };
  }

  async recheckSimilarity(entityType: SuggestionEntityType, id: string, actorId: string) {
    await this.ensureWikiModerator(actorId, 'recheck-similarity', entityType, id);
    const record = await this.findRawRecord(entityType, id);
    if (!record) {
      throw new NotFoundException('Suggestion not found');
    }

    const existing = await this.fetchEntitySimilarityCandidates(entityType, id);
    const analysis = await evaluateSuggestionSimilarity(record, existing);
    const creationState = resolveWikiCreationStateFromSimilarity(analysis.decision);

    assertWikiSuggestionTransition(
      record.suggestionStatus as SuggestionStatus,
      creationState.status,
    );

    const updated = await this.updateSuggestion(entityType, id, {
      similarityMatches: analysis.matches as unknown as SimilarityMatch[],
      suggestionStatus: creationState.status,
      approvedAt: creationState.status === SuggestionStatus.APPROVED ? new Date() : null,
      rejectionReason: null,
    });

    await this.writeSuggestionAudit({
      action: 'WIKI_SUGGESTION_SIMILARITY_RECHECKED',
      entityType,
      entityId: id,
      actorId,
      metadata: {
        fromStatus: record.suggestionStatus,
        toStatus: creationState.status,
        highestScore: analysis.highestScore,
        autoApprove: analysis.autoApprove,
        matchesCount: analysis.matches.length,
      },
    });

    return {
      updated,
      highestScore: analysis.highestScore,
      autoApprove: analysis.autoApprove,
      matches: analysis.matches,
    };
  }

  private async ensureWikiModerator(
    actorId: string,
    operation: string,
    entityType?: SuggestionEntityType,
    entityId?: string,
  ) {
    const normalizedActorId = String(actorId || '').trim();
    if (!normalizedActorId) {
      await this.auditModerationAccessIssue({
        reason: 'MISSING_ACTOR_ID',
        endpoint: operation,
        entityType,
        entityId,
      });
      throw new BadRequestException('actorId is required');
    }

    const actor = await this.prisma.actor.findUnique({
      where: { id: normalizedActorId },
      select: {
        id: true,
        role: true,
        memberships: {
          where: {
            status: ActorMembershipStatus.ACTIVE,
            role: {
              in: [ActorMembershipRole.OWNER, ActorMembershipRole.ADMIN, ActorMembershipRole.MANAGER],
            },
          },
          select: { id: true },
          take: 1,
        },
      },
    });

    if (!actor) {
      await this.auditModerationAccessIssue({
        reason: 'INVALID_ACTOR_ID',
        actorId: normalizedActorId,
        endpoint: operation,
        entityType,
        entityId,
      });
      throw new BadRequestException('actorId is invalid');
    }

    const isSystemActor = actor.role === Rol.SYSTEM;
    const hasPrivilegedMembership = actor.memberships.length > 0;

    if (!isSystemActor && !hasPrivilegedMembership) {
      await this.auditModerationAccessIssue({
        reason: 'ACTOR_NOT_PRIVILEGED',
        actorId: normalizedActorId,
        endpoint: operation,
        entityType,
        entityId,
        metadata: {
          actorRole: actor.role,
          hasPrivilegedMembership,
        },
      });
      throw new UnauthorizedException('actorId is not authorized for wiki moderation');
    }
  }

  private normalizeSuggestion(
    entityType: SuggestionEntityType,
    entity: Record<string, unknown>,
  ): SuggestionListItem {
    return {
      entityType,
      id: String(entity.id || ''),
      name: String(entity.name ?? entity.versionName ?? ''),
      suggestionStatus: entity.suggestionStatus as SuggestionStatus,
      suggestedBy: (entity.suggestedBy as string | null) ?? null,
      approvedBy: (entity.approvedBy as string | null) ?? null,
      approvedAt: (entity.approvedAt as Date | null) ?? null,
      rejectionReason: (entity.rejectionReason as string | null) ?? null,
      similarityMatches: entity.similarityMatches,
      createdAt: (entity.createdAt as Date) ?? new Date(0),
      updatedAt: (entity.updatedAt as Date) ?? new Date(0),
      payload: entity,
    };
  }

  private async fetchEntitySuggestions(
    entityType: SuggestionEntityType,
    status?: SuggestionStatus,
    query?: string,
  ): Promise<SuggestionListItem[]> {
    const normalizedQuery = query?.trim().toLowerCase();

    if (entityType === 'publisher') {
      const rows = await this.prisma.publisher.findMany({
        where: status ? { suggestionStatus: status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      return rows
        .filter((row) => (!normalizedQuery ? true : row.name.toLowerCase().includes(normalizedQuery)))
        .map((row) => this.normalizeSuggestion(entityType, row as unknown as Record<string, unknown>));
    }

    if (entityType === 'collectionType') {
      const rows = await this.prisma.collectionType.findMany({
        where: status ? { suggestionStatus: status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      return rows
        .filter((row) => (!normalizedQuery ? true : row.name.toLowerCase().includes(normalizedQuery)))
        .map((row) => this.normalizeSuggestion(entityType, row as unknown as Record<string, unknown>));
    }

    if (entityType === 'collectionTag') {
      const rows = await this.prisma.collectionTag.findMany({
        where: status ? { suggestionStatus: status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      return rows
        .filter((row) => (!normalizedQuery ? true : row.name.toLowerCase().includes(normalizedQuery)))
        .map((row) => this.normalizeSuggestion(entityType, row as unknown as Record<string, unknown>));
    }

    if (entityType === 'collection') {
      const rows = await this.prisma.collection.findMany({
        where: status ? { suggestionStatus: status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      return rows
        .filter((row) => (!normalizedQuery ? true : row.name.toLowerCase().includes(normalizedQuery)))
        .map((row) => this.normalizeSuggestion(entityType, row as unknown as Record<string, unknown>));
    }

    if (entityType === 'item') {
      const rows = await this.prisma.item.findMany({
        where: status ? { suggestionStatus: status } : undefined,
        orderBy: { createdAt: 'desc' },
        take: 500,
      });
      return rows
        .filter((row) => (!normalizedQuery ? true : row.name.toLowerCase().includes(normalizedQuery)))
        .map((row) => this.normalizeSuggestion(entityType, row as unknown as Record<string, unknown>));
    }

    const rows = await this.prisma.itemVersion.findMany({
      where: status ? { suggestionStatus: status } : undefined,
      orderBy: { createdAt: 'desc' },
      take: 500,
    });

    return rows
      .filter((row) => {
        if (!normalizedQuery) return true;
        return row.versionName.toLowerCase().includes(normalizedQuery);
      })
      .map((row) => this.normalizeSuggestion(entityType, row as unknown as Record<string, unknown>));
  }

  private async findRawRecord(entityType: SuggestionEntityType, id: string): Promise<Record<string, unknown> | null> {
    if (entityType === 'publisher') return this.prisma.publisher.findUnique({ where: { id } }) as unknown as Record<string, unknown>;
    if (entityType === 'collectionType') return this.prisma.collectionType.findUnique({ where: { id } }) as unknown as Record<string, unknown>;
    if (entityType === 'collectionTag') return this.prisma.collectionTag.findUnique({ where: { id } }) as unknown as Record<string, unknown>;
    if (entityType === 'collection') return this.prisma.collection.findUnique({ where: { id } }) as unknown as Record<string, unknown>;
    if (entityType === 'item') return this.prisma.item.findUnique({ where: { id } }) as unknown as Record<string, unknown>;
    return this.prisma.itemVersion.findUnique({ where: { id } }) as unknown as Record<string, unknown>;
  }

  private async updateSuggestion(
    entityType: SuggestionEntityType,
    id: string,
    data: Record<string, unknown>,
  ) {
    if (entityType === 'publisher') return this.prisma.publisher.update({ where: { id }, data });
    if (entityType === 'collectionType') return this.prisma.collectionType.update({ where: { id }, data });
    if (entityType === 'collectionTag') return this.prisma.collectionTag.update({ where: { id }, data });
    if (entityType === 'collection') return this.prisma.collection.update({ where: { id }, data });
    if (entityType === 'item') return this.prisma.item.update({ where: { id }, data });
    return this.prisma.itemVersion.update({ where: { id }, data });
  }

  private async hardDeleteSuggestion(entityType: SuggestionEntityType, id: string) {
    if (entityType === 'publisher') return this.prisma.publisher.delete({ where: { id } });
    if (entityType === 'collectionType') return this.prisma.collectionType.delete({ where: { id } });
    if (entityType === 'collectionTag') return this.prisma.collectionTag.delete({ where: { id } });
    if (entityType === 'collection') return this.prisma.collection.delete({ where: { id } });
    if (entityType === 'item') return this.prisma.item.delete({ where: { id } });
    return this.prisma.itemVersion.delete({ where: { id } });
  }

  private async findPurgeCandidates(
    entityType: SuggestionEntityType,
    statuses: SuggestionStatus[],
    cutoff: Date,
    limit: number,
  ) {
    const where = {
      suggestionStatus: { in: statuses },
      updatedAt: { lte: cutoff },
    };

    if (entityType === 'publisher') {
      const rows = await this.prisma.publisher.findMany({ where, select: { id: true }, take: limit });
      return rows.map((row) => row.id);
    }
    if (entityType === 'collectionType') {
      const rows = await this.prisma.collectionType.findMany({ where, select: { id: true }, take: limit });
      return rows.map((row) => row.id);
    }
    if (entityType === 'collectionTag') {
      const rows = await this.prisma.collectionTag.findMany({ where, select: { id: true }, take: limit });
      return rows.map((row) => row.id);
    }
    if (entityType === 'collection') {
      const rows = await this.prisma.collection.findMany({ where, select: { id: true }, take: limit });
      return rows.map((row) => row.id);
    }
    if (entityType === 'item') {
      const rows = await this.prisma.item.findMany({ where, select: { id: true }, take: limit });
      return rows.map((row) => row.id);
    }

    const rows = await this.prisma.itemVersion.findMany({ where, select: { id: true }, take: limit });
    return rows.map((row) => row.id);
  }

  private async fetchEntitySimilarityCandidates(entityType: SuggestionEntityType, currentId: string) {
    if (entityType === 'publisher') {
      const rows = await this.prisma.publisher.findMany({ where: { id: { not: currentId } }, take: 300 });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        data: row as unknown as Record<string, unknown>,
      }));
    }

    if (entityType === 'collectionType') {
      const rows = await this.prisma.collectionType.findMany({ where: { id: { not: currentId } }, take: 300 });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        data: row as unknown as Record<string, unknown>,
      }));
    }

    if (entityType === 'collectionTag') {
      const rows = await this.prisma.collectionTag.findMany({ where: { id: { not: currentId } }, take: 300 });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        data: row as unknown as Record<string, unknown>,
      }));
    }

    if (entityType === 'collection') {
      const rows = await this.prisma.collection.findMany({ where: { id: { not: currentId } }, take: 300 });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        data: row as unknown as Record<string, unknown>,
      }));
    }

    if (entityType === 'item') {
      const rows = await this.prisma.item.findMany({ where: { id: { not: currentId } }, take: 300 });
      return rows.map((row) => ({
        id: row.id,
        name: row.name,
        data: row as unknown as Record<string, unknown>,
      }));
    }

    const rows = await this.prisma.itemVersion.findMany({ where: { id: { not: currentId } }, take: 300 });
    return rows.map((row) => ({
      id: row.id,
      name: row.versionName,
      data: row as unknown as Record<string, unknown>,
    }));
  }
}
