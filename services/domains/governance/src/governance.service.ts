import {
    CreateGovernanceSuggestionDto,
    CreateGovernanceVoteDto,
    GovernanceSuggestionResponseDto,
} from '@collexionis/lib/dtos';
import {
    GovernanceEntityType,
    GovernanceSuggestionStatus,
    GovernanceVoteType,
    NotificationType,
} from '@collexionis/lib/enums';
import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import {
    BadRequestException,
    ForbiddenException,
    Injectable,
    Logger,
    NotFoundException,
} from '@nestjs/common';
import { assertGovernanceSuggestionTransition } from './governance-state-machine.util';
import { PrismaService } from './prisma.service';

/**
 * Sentinel FieldName used by wiki services to register a "creation"
 * suggestion in governance. When set, createSuggestion skips the
 * auto-approve-from-none rule and routes the suggestion directly to the
 * status decided by the wiki similarity engine.
 */
const CREATION_FIELD_NAME = '__create__';

const DEFAULT_VOTE_THRESHOLD_PERCENTAGE = 60;
const DEFAULT_VOTE_REJECTION_THRESHOLD_PERCENTAGE = 35;
const DEFAULT_VOTE_MINIMUM_REQUIRED = 3;
const DEFAULT_SUGGESTION_EXPIRY_MINUTES = 5;
const DEFAULT_SYSTEM_REVIEW_EXPIRY_MINUTES = 10;
const DEFAULT_EXPERT_REVIEW_EXPIRY_MINUTES = 15;
const GOVERNANCE_CONFIG_TTL_MS = 30 * 1000;
const AUTOMATICS_ADMIN_URL = process.env.AUTOMATICS_API_URL || 'http://localhost:3012';
const WIKI_API_URL = process.env.WIKI_API_URL || 'http://localhost:3004';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';
const APPROVAL_AUDIT_EVENTS = new Set([
  'AUTO_APPROVED_FROM_NONE',
  'PUBLISHER_DECIDED',
  'COMMUNITY_THRESHOLD_REACHED',
  'SYSTEM_DECIDED',
  'EXPERT_DECIDED',
  'CHANGE_APPLIED',
  'SUGGESTION_CLOSED',
]);

type GovernanceAuditActorType =
  | 'USER'
  | 'PUBLISHER'
  | 'COMMUNITY'
  | 'COLLABORATOR'
  | 'EXPERT'
  | 'SYSTEM'
  | 'AUTOMATICS';

type GovernanceAuditDecisionSource =
  | 'USER_ACTION'
  | 'PUBLISHER_REVIEW'
  | 'COMMUNITY_VOTE'
  | 'SYSTEM_REVIEW'
  | 'EXPERT_REVIEW'
  | 'AUTOMATED_RULE';

type GovernanceAuditEventType =
  | 'SUGGESTION_CREATED'
  | 'ROUTED_TO_PUBLISHER'
  | 'ROUTED_TO_COMMUNITY'
  | 'AUTO_APPROVED_FROM_NONE'
  | 'VOTE_RECORDED'
  | 'PUBLISHER_DECIDED'
  | 'COMMUNITY_THRESHOLD_REACHED'
  | 'ESCALATED_TO_SYSTEM'
  | 'ESCALATED_TO_EXPERT'
  | 'SYSTEM_DECIDED'
  | 'EXPERT_DECIDED'
  | 'CHANGE_APPLIED'
  | 'SUGGESTION_CLOSED';

type AudienceResolution = {
  eligibleVoterIds: Set<string>;
  publisherReviewerId: string | null;
};

type GovernanceAuditFeedEntry = {
  Id: string;
  SuggestionId: string;
  Timestamp: string;
  EventType: string;
  Action: string;
  Actor: {
    Id: string | null;
    Raw: string;
    Type: string;
    DecisionSource: string;
  };
  Suggestion: {
    Id: string;
    Status: string;
    EntityType: string;
    EntityId: string;
    FieldName: string;
    OldValue: string | null;
    NewValue: string | null;
    EntityLabel: string;
    EntityName: string;
    EntityImageUrl?: string | null;
  };
  Details: Record<string, unknown>;
};

type GovernanceAuditFeedResponse = {
  Items: GovernanceAuditFeedEntry[];
  Page: number;
  Limit: number;
  HasMore: boolean;
};

@Injectable()
export class GovernanceSuggestionService {
  private readonly logger = new Logger(GovernanceSuggestionService.name);
  private governanceConfigCache: {
    voteThresholdPercentage: number;
    voteRejectionThresholdPercentage: number;
    voteMinimumRequired: number;
    suggestionExpiryMinutes: number;
    systemReviewExpiryMinutes: number;
    expertReviewExpiryMinutes: number;
  } | null = null;
  private governanceConfigCacheAt = 0;

  constructor(
    private prisma: PrismaService,
  ) {}

  private resolveCentralAuditActorId(actor: string, actorType: GovernanceAuditActorType): string | null {
    if (actorType === 'SYSTEM' || actorType === 'AUTOMATICS') return null;
    const value = String(actor || '').trim();
    return value || null;
  }

  private async writeGovernanceAuditEntry(input: {
    suggestionId: string;
    eventType: GovernanceAuditEventType;
    actor: string;
    actorType: GovernanceAuditActorType;
    decisionSource: GovernanceAuditDecisionSource;
    details?: Record<string, unknown>;
  }): Promise<void> {
    const detailsPayload = {
      eventType: input.eventType,
      actorType: input.actorType,
      decisionSource: input.decisionSource,
      ...(input.details || {}),
    };

    await this.prisma.governanceAuditLog.create({
      data: {
        suggestionId: input.suggestionId,
        action: input.eventType,
        actor: input.actor,
        details: JSON.stringify(detailsPayload),
      },
    });

    // Central AuditLog is secondary/cross-domain. A schema drift (e.g. a
    // column not yet migrated) must never abort the primary governance write.
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: this.resolveCentralAuditActorId(input.actor, input.actorType),
          action: `GOVERNANCE_${input.eventType}`,
          entity: 'Suggestion',
          entityId: input.suggestionId,
          metadata: {
            domain: 'governance',
            eventType: input.eventType,
            actorType: input.actorType,
            decisionSource: input.decisionSource,
            actorRaw: input.actor,
            details: input.details || {},
          } as any,
        },
      });
    } catch (auditErr) {
      this.logger.warn('[auditEvent] Central AuditLog write failed (non-fatal):', auditErr);
    }
  }

  private isNoneLike(value?: unknown): boolean {
    const normalized = String(value ?? '').trim().toLowerCase();
    return (
      !normalized ||
      normalized === 'none' ||
      normalized === 'null' ||
      normalized === 'undefined' ||
      normalized === 'sin valor' ||
      normalized === 'n/a' ||
      normalized === '-'
    );
  }

  private shouldAutoApproveFromNone(oldValue?: string | null, newValue?: string | null): boolean {
    return this.isNoneLike(oldValue) && !this.isNoneLike(newValue);
  }

  private parseAuditDetails(details?: string | null): Record<string, unknown> {
    if (!details) return {};
    try {
      const parsed = JSON.parse(details);
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
      return { raw: parsed };
    } catch {
      return { raw: details };
    }
  }

  /**
   * Create a new suggestion from a user.
   * Immediately routes to the correct review stage:
   *   - Auto-approved  → APPROVED  (oldValue is none, or creation without similar items)
   *   - Publisher found → PENDING_PUBLISHER
   *   - No publisher   → PENDING_COMMUNITY
   */
  async createSuggestion(
    data: CreateGovernanceSuggestionDto,
    proposedBy: string,
  ): Promise<GovernanceSuggestionResponseDto> {
    try {
      this.logger.debug(
        `Creating suggestion for ${data.EntityType}.${data.FieldName} by ${proposedBy}`,
      );

      const baseSuggestionData = {
        entityType: data.EntityType,
        tableName: data.TableName,
        fieldName: data.FieldName,
        entityId: data.EntityId,
        oldValue: data.OldValue,
        newValue: data.NewValue,
        proposedBy,
        status: GovernanceSuggestionStatus.OPEN,
        votesApprove: 0,
        votesReject: 0,
      };

      let suggestion;
      try {
        suggestion = await this.prisma.suggestion.create({
          data: {
            ...baseSuggestionData,
            payload: data.Payload as any,
          },
        });
      } catch (innerErr) {
        // Backward compatibility for environments where Suggestion.payload is not yet migrated.
        if (this.isMissingPayloadColumnError(innerErr)) {
          this.logger.warn(
            'Suggestion.payload column missing in DB; retrying suggestion creation without payload field.',
          );
          suggestion = await this.prisma.suggestion.create({ data: baseSuggestionData as any });
        } else {
          throw innerErr;
        }
      }

      await this.writeGovernanceAuditEntry({
        suggestionId: suggestion.id,
        eventType: 'SUGGESTION_CREATED',
        actor: proposedBy,
        actorType: 'USER',
        decisionSource: 'USER_ACTION',
        details: {
          entityType: data.EntityType,
          entityId: data.EntityId,
          tableName: data.TableName,
          fieldName: data.FieldName,
          oldValue: data.OldValue ?? null,
          newValue: data.NewValue ?? null,
          payload: data.Payload ?? null,
          status: suggestion.status,
        },
      });

      // ── Step 1b (creation): synthetic creation suggestions route directly
      // to the status decided by the wiki similarity engine. They MUST skip
      // the auto-approve-from-none rule (creation has oldValue=none by
      // definition) and skip publisher resolution (the entity has not been
      // approved yet, so it cannot drive ownership lookups).
      if (CREATION_FIELD_NAME === data.FieldName) {
        const routed = await this.routeCreationSuggestion(suggestion, data, proposedBy);
        return this.toResponseDto(routed);
      }

      // ── Step 2a (modification): auto-approve when previous value was none ──
      if (this.shouldAutoApproveFromNone(suggestion.oldValue, suggestion.newValue)) {
        await this.closeSuggestion(
          {
            ...suggestion,
            votesApprove: 0,
            votesReject: 0,
          },
          GovernanceSuggestionStatus.APPROVED,
          null,
          {
            actor: 'SYSTEM',
            actorType: 'SYSTEM',
            decisionSource: 'AUTOMATED_RULE',
            closureReason: 'AUTO_APPROVED_FROM_NONE',
          },
        );

        await this.writeGovernanceAuditEntry({
          suggestionId: suggestion.id,
          eventType: 'AUTO_APPROVED_FROM_NONE',
          actor: 'SYSTEM',
          actorType: 'SYSTEM',
          decisionSource: 'AUTOMATED_RULE',
          details: {
            field: data.FieldName,
            oldValue: data.OldValue ?? null,
            newValue: data.NewValue ?? null,
            reason: 'OLD_VALUE_NONE',
          },
        });

        const autoApproved = await this.prisma.suggestion.findUnique({ where: { id: suggestion.id } });
        return this.toResponseDto(autoApproved || suggestion);
      }

      // ── Steps 3 & 4: route to publisher review or community voting ──
      const audience = await this.resolveAudienceForSuggestion(suggestion);

      if (audience.publisherReviewerId && audience.publisherReviewerId !== proposedBy) {
        // Publisher exists → PENDING_PUBLISHER (publisher has final say)
        assertGovernanceSuggestionTransition(
          suggestion.status as GovernanceSuggestionStatus,
          GovernanceSuggestionStatus.PENDING_PUBLISHER,
        );
        const updated = await this.prisma.suggestion.update({
          where: { id: suggestion.id },
          data: { status: GovernanceSuggestionStatus.PENDING_PUBLISHER },
        });

        await this.dispatchNotificationEvent({
          recipientIds: [audience.publisherReviewerId],
          type: NotificationType.PUBLISHER_REVIEW_REQUESTED,
          title: 'Sugerencia pendiente de revisión del publisher',
          body: `Se propuso un cambio en ${suggestion.entityType} (${suggestion.fieldName})`,
          actionUrl: `/governance/suggestions/${suggestion.id}`,
          suggestionId: suggestion.id,
          pushData: {
            type: NotificationType.PUBLISHER_REVIEW_REQUESTED,
            suggestionId: suggestion.id,
          },
        });

        await this.writeGovernanceAuditEntry({
          suggestionId: suggestion.id,
          eventType: 'ROUTED_TO_PUBLISHER',
          actor: 'SYSTEM',
          actorType: 'SYSTEM',
          decisionSource: 'AUTOMATED_RULE',
          details: {
            publisherReviewerId: audience.publisherReviewerId,
            fromStatus: suggestion.status,
            toStatus: GovernanceSuggestionStatus.PENDING_PUBLISHER,
          },
        });

        return this.toResponseDto(updated);
      }

      // No publisher → PENDING_COMMUNITY
      assertGovernanceSuggestionTransition(
        suggestion.status as GovernanceSuggestionStatus,
        GovernanceSuggestionStatus.PENDING_COMMUNITY,
      );
      const updated = await this.prisma.suggestion.update({
        where: { id: suggestion.id },
        data: { status: GovernanceSuggestionStatus.PENDING_COMMUNITY },
      });

      await this.notifyEligibleVotersOfSuggestion(
        updated,
        NotificationType.SUGGESTION_MOVED_TO_COMMUNITY,
      );

      // If no eligible voters exist, evaluate immediately so creator implicit vote can close the suggestion.
      await this.evaluateCommunityVote(updated.id);

      await this.writeGovernanceAuditEntry({
        suggestionId: suggestion.id,
        eventType: 'ROUTED_TO_COMMUNITY',
        actor: 'SYSTEM',
        actorType: 'SYSTEM',
        decisionSource: 'AUTOMATED_RULE',
        details: {
          eligibleVoters: audience.eligibleVoterIds.size,
          fromStatus: suggestion.status,
          toStatus: GovernanceSuggestionStatus.PENDING_COMMUNITY,
        },
      });

      return this.toResponseDto(updated);
    } catch (err) {
      this.logger.error('Error creating suggestion:', err);
      throw new BadRequestException(this.describeSuggestionCreateFailure(err));
    }
  }

  /**
   * Route a creation suggestion (FieldName === '__create__') to the status
   * decided by the wiki similarity engine. The target status arrives via
   * `Payload.targetStatus` and must be one of PENDING_PUBLISHER,
   * PENDING_COMMUNITY or PENDING_SYSTEM.
   */
  private async routeCreationSuggestion(
    suggestion: { id: string; status: string },
    data: CreateGovernanceSuggestionDto,
    _proposedBy: string,
  ) {
    const requestedRaw =
      data.Payload && typeof data.Payload === 'object'
        ? (data.Payload as { targetStatus?: unknown }).targetStatus
        : undefined;
    const requested = String(requestedRaw || '').trim() as GovernanceSuggestionStatus;
    const allowed: GovernanceSuggestionStatus[] = [
      GovernanceSuggestionStatus.PENDING_PUBLISHER,
      GovernanceSuggestionStatus.PENDING_COMMUNITY,
      GovernanceSuggestionStatus.PENDING_SYSTEM,
    ];
    const targetStatus = allowed.includes(requested)
      ? requested
      : GovernanceSuggestionStatus.PENDING_COMMUNITY;

    assertGovernanceSuggestionTransition(
      suggestion.status as GovernanceSuggestionStatus,
      targetStatus,
    );

    const updated = await this.prisma.suggestion.update({
      where: { id: suggestion.id },
      data: { status: targetStatus },
    });

    const auditEvent =
      targetStatus === GovernanceSuggestionStatus.PENDING_PUBLISHER
        ? 'ROUTED_TO_PUBLISHER'
        : targetStatus === GovernanceSuggestionStatus.PENDING_COMMUNITY
          ? 'ROUTED_TO_COMMUNITY'
          : 'ESCALATED_TO_SYSTEM';

    await this.writeGovernanceAuditEntry({
      suggestionId: suggestion.id,
      eventType: auditEvent as GovernanceAuditEventType,
      actor: 'SYSTEM',
      actorType: 'SYSTEM',
      decisionSource: 'AUTOMATED_RULE',
      details: {
        reason: 'WIKI_CREATION_SIMILARITY',
        fromStatus: suggestion.status,
        toStatus: targetStatus,
        entityType: data.EntityType,
        entityId: data.EntityId,
      },
    });

    // Best-effort notification for community and publisher branches. System
    // review does not need a notification (handled by reconcile job).
    try {
      if (targetStatus === GovernanceSuggestionStatus.PENDING_COMMUNITY) {
        await this.notifyEligibleVotersOfSuggestion(
          updated,
          NotificationType.SUGGESTION_MOVED_TO_COMMUNITY,
        );
        // Trigger immediate evaluation in case no eligible voters exist.
        await this.evaluateCommunityVote(updated.id);
      } else if (targetStatus === GovernanceSuggestionStatus.PENDING_PUBLISHER) {
        const audience = await this.resolveAudienceForSuggestion(updated);
        if (audience.publisherReviewerId) {
          await this.dispatchNotificationEvent({
            recipientIds: [audience.publisherReviewerId],
            type: NotificationType.PUBLISHER_REVIEW_REQUESTED,
            title: 'Nueva entidad pendiente de revisión del publisher',
            body: `Se creó una nueva ${data.EntityType.toLowerCase()} que requiere tu revisión.`,
            actionUrl: `/governance/suggestions/${updated.id}`,
            suggestionId: updated.id,
            pushData: {
              type: NotificationType.PUBLISHER_REVIEW_REQUESTED,
              suggestionId: updated.id,
            },
          });
        }
      }
    } catch (notifyErr) {
      this.logger.warn(
        `[routeCreationSuggestion] notification dispatch failed (non-fatal): ${notifyErr instanceof Error ? notifyErr.message : String(notifyErr)}`,
      );
    }

    return updated;
  }

  private isMissingPayloadColumnError(err: unknown): boolean {
    const message =
      typeof err === 'object' && err && 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : String(err || '');

    return (
      message.includes('column')
      && message.includes('payload')
      && (
        message.includes('does not exist')
        || message.includes('Unknown arg `payload`')
      )
    );
  }

  private describeSuggestionCreateFailure(err: unknown): string {
    if (this.isMissingPayloadColumnError(err)) {
      return 'Governance database schema is outdated: missing Suggestion.payload column. Apply dual-image migration and restart governance.';
    }

    const message =
      typeof err === 'object' && err && 'message' in err
        ? String((err as { message?: unknown }).message || '')
        : '';

    if (message.includes('Invalid `this.prisma.suggestion.create()')) {
      return 'Invalid suggestion payload for current governance schema.';
    }

    return 'Failed to create suggestion';
  }

  /**
   * Get all suggestions with optional filters
   */
  async getSuggestions(filters?: {
    status?: GovernanceSuggestionStatus;
    entityType?: GovernanceEntityType;
    entityId?: string;
    page?: number;
    limit?: number;
  }): Promise<GovernanceSuggestionResponseDto[]> {
    const page = filters?.page && filters.page > 0 ? Math.floor(filters.page) : 1;
    const limit = Math.max(1, Math.min(200, Math.floor(filters?.limit || 100)));
    const suggestions = await this.prisma.suggestion.findMany({
      where: {
        status: filters?.status,
        entityType: filters?.entityType,
        entityId: filters?.entityId,
      },
      orderBy: { createdAt: 'desc' },
      skip: (page - 1) * limit,
      take: limit,
    });

    return suggestions.map((s) => this.toResponseDto(s));
  }

  async getVotingFeedForActor(
    actorId: string,
    options?: { actionableOnly?: boolean; limit?: number },
  ): Promise<any[]> {
    const actionableOnly = options?.actionableOnly !== false;
    const safeLimit = Math.max(10, Math.min(200, Number(options?.limit || (actionableOnly ? 80 : 120))));

    const openStatuses = [
      GovernanceSuggestionStatus.OPEN,
      GovernanceSuggestionStatus.PENDING_PUBLISHER,
      GovernanceSuggestionStatus.PENDING_COMMUNITY,
      GovernanceSuggestionStatus.PENDING_SYSTEM,
      GovernanceSuggestionStatus.PENDING_EXPERT,
    ];

    // Votations tab: only suggestions in community voting phase (not yet resolved by publisher/system/expert)
    // History mode: all statuses including closed
    const votableStatuses = actionableOnly
      ? [GovernanceSuggestionStatus.PENDING_COMMUNITY]
      : [
          ...openStatuses,
          GovernanceSuggestionStatus.APPROVED,
          GovernanceSuggestionStatus.REJECTED,
          GovernanceSuggestionStatus.EXPIRED,
          GovernanceSuggestionStatus.CANCELLED,
        ];

    const relevantIds = await this.resolveRelevantEntityIdsForActor(actorId);
    const relevanceOr: any[] = [{ proposedBy: actorId }];

    if (relevantIds.collectionIds.length > 0) {
      relevanceOr.push({
        entityType: GovernanceEntityType.COLLECTION,
        entityId: { in: relevantIds.collectionIds },
      });
    }

    if (relevantIds.itemIds.length > 0) {
      relevanceOr.push({
        entityType: GovernanceEntityType.ITEM,
        entityId: { in: relevantIds.itemIds },
      });
    }

    if (relevantIds.itemVersionIds.length > 0) {
      relevanceOr.push({
        entityType: GovernanceEntityType.ITEM_VERSION,
        entityId: { in: relevantIds.itemVersionIds },
      });
    }

    const suggestions = await this.prisma.suggestion.findMany({
      where: {
        status: { in: votableStatuses as any[] },
        OR: relevanceOr,
      },
      include: {
        votes: {
          select: { voterId: true, voteType: true, votedAt: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      take: safeLimit,
    });

    const audienceCache = new Map<string, AudienceResolution>();
    const displayCache = new Map<string, { entityLabel: string; entityName: string; entityImageUrl?: string | null }>();

    const getAudience = async (suggestion: any): Promise<AudienceResolution> => {
      const key = `${suggestion.entityType}:${suggestion.entityId}`;
      const cached = audienceCache.get(key);
      if (cached) return cached;
      const resolved = await this.resolveAudienceForSuggestion(suggestion);
      audienceCache.set(key, resolved);
      return resolved;
    };

    const getDisplay = async (suggestion: any) => {
      const key = `${suggestion.entityType}:${suggestion.entityId}`;
      const cached = displayCache.get(key);
      if (cached) return cached;
      const resolved = await this.resolveSuggestionDisplay(suggestion);
      displayCache.set(key, resolved);
      return resolved;
    };

    const enriched = await Promise.all(
      suggestions.map(async (suggestion) => {
        const base = this.toResponseDto(suggestion);
        const userVote = suggestion.votes.find((v) => v.voterId === actorId);
        const userIsCreator = suggestion.proposedBy === actorId;
        const isClosed =
          base.Status === GovernanceSuggestionStatus.APPROVED ||
          base.Status === GovernanceSuggestionStatus.REJECTED ||
          base.Status === GovernanceSuggestionStatus.EXPIRED ||
          base.Status === GovernanceSuggestionStatus.CANCELLED;

        let audience: AudienceResolution = {
          eligibleVoterIds: new Set<string>(),
          publisherReviewerId: null,
        };
        let userIsEligibleOwner = false;
        let userIsPublisherReviewer = false;

        if (!isClosed) {
          audience = await getAudience(suggestion);
          userIsEligibleOwner = audience.eligibleVoterIds.has(actorId);
          userIsPublisherReviewer = audience.publisherReviewerId === actorId;
          const belongsToActor = userIsCreator || userIsEligibleOwner || userIsPublisherReviewer;
          if (!belongsToActor) return null;
        }

        const pendingAudience = new Set(audience.eligibleVoterIds);
        const implicitApproveVotes = 1;
        const totalVotes = (suggestion.votesApprove ?? 0) + (suggestion.votesReject ?? 0) + implicitApproveVotes;

        const audienceSize = isClosed
          ? totalVotes
          : base.Status === GovernanceSuggestionStatus.PENDING_PUBLISHER ||
            (base.Status === GovernanceSuggestionStatus.OPEN && !!audience.publisherReviewerId)
            ? 1
            : pendingAudience.size + 1;

        const missingVotes = isClosed ? 0 : Math.max(0, audienceSize - totalVotes);
        const totalForPercent = Math.max(1, isClosed ? totalVotes : audienceSize);
        const yesPercent = Number(((((suggestion.votesApprove ?? 0) + implicitApproveVotes) / totalForPercent) * 100).toFixed(1));
        const noPercent = Number((((suggestion.votesReject ?? 0) / totalForPercent) * 100).toFixed(1));
        const missingPercent = isClosed
          ? 0
          : Number(((missingVotes / totalForPercent) * 100).toFixed(1));

        // Determine review stage from persisted status (not re-computed)
        const reviewStage: string =
          base.Status === GovernanceSuggestionStatus.PENDING_PUBLISHER
            ? 'PUBLISHER_REVIEW'
            : base.Status === GovernanceSuggestionStatus.PENDING_SYSTEM
              ? 'SYSTEM_REVIEW'
              : base.Status === GovernanceSuggestionStatus.PENDING_EXPERT
                ? 'EXPERT_REVIEW'
                : isClosed
                  ? 'SYSTEM_REVIEW'
                  : base.Status === GovernanceSuggestionStatus.OPEN && !!audience.publisherReviewerId
                    ? 'PUBLISHER_REVIEW'
                    : 'COMMUNITY_VOTING';

        const isOpen = openStatuses.includes(base.Status as GovernanceSuggestionStatus);

        const canVote =
          isOpen &&
          !userVote &&
          !userIsCreator &&
          (base.Status === GovernanceSuggestionStatus.PENDING_PUBLISHER
            ? userIsPublisherReviewer
            : base.Status === GovernanceSuggestionStatus.OPEN && !!audience.publisherReviewerId
              ? userIsPublisherReviewer
              : userIsEligibleOwner);

        const sortBucket = isOpen ? (canVote ? 0 : 1) : 2;

        const display = await getDisplay(suggestion);

        return {
          ...base,
          ...display,
          votes: {
            ...base.Votes,
            audienceSize,
            missing: missingVotes,
            yesPercent,
            noPercent,
            missingPercent,
            userVoted: !!userVote || userIsCreator,
            userVoteType: userIsCreator ? GovernanceVoteType.APPROVE : userVote?.voteType,
          },
          reviewStage,
          publisherReviewerId: audience.publisherReviewerId,
          canVote,
          isCreator: userIsCreator,
          sortBucket,
          latestVoteAt: userVote?.votedAt,
        };
      }),
    );

    return enriched
      .filter((entry): entry is NonNullable<typeof entry> => !!entry)
      .filter((entry) => (actionableOnly ? entry.canVote : true))
      .sort((a, b) => {
        if (a.sortBucket !== b.sortBucket) return a.sortBucket - b.sortBucket;
        return new Date(b.CreatedAt).getTime() - new Date(a.CreatedAt).getTime();
      });
  }

  private async resolveRelevantEntityIdsForActor(actorId: string): Promise<{
    collectionIds: string[];
    itemIds: string[];
    itemVersionIds: string[];
  }> {
    const [ownedCollections, ownedItems, ownedItemVersions, actor] = await Promise.all([
      this.prisma.userCollection.findMany({
        where: { UserId: actorId },
        select: { CollectionId: true },
      }),
      this.prisma.userItem.findMany({
        where: { UserId: actorId },
        select: { ItemId: true },
      }),
      this.prisma.userItemVersion.findMany({
        where: { UserId: actorId },
        select: { ItemVersionId: true },
      }),
      this.prisma.actor.findUnique({
        where: { id: actorId },
        select: { organizationId: true },
      }),
    ]);

    const collectionIds = new Set<string>(ownedCollections.map((c) => c.CollectionId).filter(Boolean));
    const itemIds = new Set<string>(ownedItems.map((i) => i.ItemId).filter(Boolean));
    const itemVersionIds = new Set<string>(ownedItemVersions.map((v) => v.ItemVersionId).filter(Boolean));

    if (itemIds.size > 0) {
      const itemParents = await this.prisma.item.findMany({
        where: { id: { in: Array.from(itemIds) } },
        select: { collectionId: true },
      });
      for (const parent of itemParents) {
        if (parent.collectionId) collectionIds.add(parent.collectionId);
      }
    }

    if (itemVersionIds.size > 0) {
      const versionParents = await this.prisma.itemVersion.findMany({
        where: { id: { in: Array.from(itemVersionIds) } },
        select: { itemId: true },
      });
      for (const parent of versionParents) {
        if (parent.itemId) itemIds.add(parent.itemId);
      }
    }

    if (actor?.organizationId) {
      const [publisherCollections, publisherItems, publisherItemVersions] = await Promise.all([
        this.prisma.collection.findMany({
          where: { publisher: { organizationId: actor.organizationId } },
          select: { id: true },
        }),
        this.prisma.item.findMany({
          where: { collection: { publisher: { organizationId: actor.organizationId } } },
          select: { id: true, collectionId: true },
        }),
        this.prisma.itemVersion.findMany({
          where: { item: { collection: { publisher: { organizationId: actor.organizationId } } } },
          select: { id: true, itemId: true },
        }),
      ]);

      for (const collection of publisherCollections) {
        if (collection.id) collectionIds.add(collection.id);
      }
      for (const item of publisherItems) {
        if (item.id) itemIds.add(item.id);
        if (item.collectionId) collectionIds.add(item.collectionId);
      }
      for (const version of publisherItemVersions) {
        if (version.id) itemVersionIds.add(version.id);
        if (version.itemId) itemIds.add(version.itemId);
      }
    }

    return {
      collectionIds: Array.from(collectionIds),
      itemIds: Array.from(itemIds),
      itemVersionIds: Array.from(itemVersionIds),
    };
  }

  /**
   * Get single suggestion with votes
   */
  async getSuggestionDetail(suggestionId: string, options?: { votesLimit?: number }): Promise<any> {
    const votesLimit = Math.max(1, Math.min(500, Math.floor(options?.votesLimit || 120)));
    const suggestion = await this.prisma.suggestion.findUnique({
      where: { id: suggestionId },
      include: {
        votes: {
          select: {
            id: true,
            voterId: true,
            voteType: true,
            reasoning: true,
            votedAt: true,
          },
          orderBy: { votedAt: 'desc' },
          take: votesLimit,
        },
      },
    });

    if (!suggestion) {
      throw new NotFoundException(`Suggestion ${suggestionId} not found`);
    }

    return {
      ...this.toResponseDto(suggestion),
      votes: suggestion.votes,
      votedBy: suggestion.votes.map((v) => v.voterId),
    };
  }

  async getSuggestionAuditTrail(
    suggestionId: string,
    options?: { page?: number; limit?: number },
  ): Promise<GovernanceAuditFeedResponse> {
    const page = options?.page && options.page > 0 ? Math.floor(options.page) : 1;
    const limit = Math.max(1, Math.min(200, Math.floor(options?.limit || 60)));

    const suggestion = await this.prisma.suggestion.findUnique({
      where: { id: suggestionId },
      select: {
        id: true,
        status: true,
        entityType: true,
        entityId: true,
        fieldName: true,
        oldValue: true,
        newValue: true,
      },
    });
    if (!suggestion) throw new NotFoundException(`Suggestion ${suggestionId} not found`);

    const logs = await this.prisma.governanceAuditLog.findMany({
      where: { suggestionId },
      orderBy: { timestamp: 'desc' },
      skip: (page - 1) * limit,
      take: limit + 1,
    });

    const display = await this.resolveSuggestionDisplay(suggestion);
    const hasMore = logs.length > limit;
    const rows = hasMore ? logs.slice(0, limit) : logs;

    const items: GovernanceAuditFeedEntry[] = rows.map((log) => {
      const parsed = this.parseAuditDetails(log.details);
      const actorType = String(parsed.actorType || 'SYSTEM');
      const decisionSource = String(parsed.decisionSource || 'AUTOMATED_RULE');
      const actorRaw = String(log.actor || 'SYSTEM');
      const actorId = this.resolveCentralAuditActorId(actorRaw, actorType as GovernanceAuditActorType);

      return {
        Id: log.id,
        SuggestionId: log.suggestionId,
        Timestamp: log.timestamp.toISOString(),
        EventType: String(parsed.eventType || log.action),
        Action: log.action,
        Actor: {
          Id: actorId,
          Raw: actorRaw,
          Type: actorType,
          DecisionSource: decisionSource,
        },
        Suggestion: {
          Id: suggestion.id,
          Status: String(suggestion.status),
          EntityType: String(suggestion.entityType),
          EntityId: String(suggestion.entityId),
          FieldName: String(suggestion.fieldName),
          OldValue: suggestion.oldValue ?? null,
          NewValue: suggestion.newValue ?? null,
          EntityLabel: display.entityLabel,
          EntityName: display.entityName,
          EntityImageUrl: display.entityImageUrl ?? null,
        },
        Details: parsed,
      };
    });

    return {
      Items: items,
      Page: page,
      Limit: limit,
      HasMore: hasMore,
    };
  }

  async getAuditFeedForActor(
    actorId: string,
    options?: { page?: number; limit?: number; approvedOnly?: boolean },
  ): Promise<GovernanceAuditFeedResponse> {
    const page = options?.page && options.page > 0 ? Math.floor(options.page) : 1;
    const limit = Math.max(1, Math.min(200, Math.floor(options?.limit || 80)));
    const approvedOnly = options?.approvedOnly !== false;

    const relevantIds = await this.resolveRelevantEntityIdsForActor(actorId);
    const relevanceOr: any[] = [{ proposedBy: actorId }];

    if (relevantIds.collectionIds.length > 0) {
      relevanceOr.push({ entityType: GovernanceEntityType.COLLECTION, entityId: { in: relevantIds.collectionIds } });
    }
    if (relevantIds.itemIds.length > 0) {
      relevanceOr.push({ entityType: GovernanceEntityType.ITEM, entityId: { in: relevantIds.itemIds } });
    }
    if (relevantIds.itemVersionIds.length > 0) {
      relevanceOr.push({ entityType: GovernanceEntityType.ITEM_VERSION, entityId: { in: relevantIds.itemVersionIds } });
    }

    const relevantSuggestions = await this.prisma.suggestion.findMany({
      where: { OR: relevanceOr },
      select: {
        id: true,
        status: true,
        entityType: true,
        entityId: true,
        fieldName: true,
        oldValue: true,
        newValue: true,
      },
      orderBy: { createdAt: 'desc' },
      take: 1200,
    });

    if (!relevantSuggestions.length) {
      return { Items: [], Page: page, Limit: limit, HasMore: false };
    }

    const suggestionMap = new Map(relevantSuggestions.map((s) => [s.id, s]));
    const allLogs = await this.prisma.governanceAuditLog.findMany({
      where: {
        suggestionId: { in: Array.from(suggestionMap.keys()) },
      },
      orderBy: { timestamp: 'desc' },
      take: 6000,
    });

    // Priority order for choosing the single audit representative per suggestion.
    // Lower number = higher priority. CHANGE_APPLIED is the most meaningful: it proves
    // the real database mutation happened. We keep only ONE log per approval cycle.
    const AUDIT_EVENT_PRIORITY: Record<string, number> = {
      CHANGE_APPLIED: 0,
      AUTO_APPROVED_FROM_NONE: 1,
      PUBLISHER_DECIDED: 2,
      COMMUNITY_THRESHOLD_REACHED: 3,
      SYSTEM_DECIDED: 4,
      EXPERT_DECIDED: 5,
      SUGGESTION_CLOSED: 6,
    };

    const filteredLogs = approvedOnly
      ? (() => {
          // Step 1: keep only logs belonging to APPROVED suggestions with relevant event types.
          const candidates = allLogs.filter((log) => {
            const suggestion = suggestionMap.get(log.suggestionId);
            if (!suggestion || String(suggestion.status) !== 'APPROVED') {
              return false;
            }

            const parsed = this.parseAuditDetails(log.details);
            const eventType = String(parsed.eventType || log.action || '').toUpperCase();
            if (!APPROVAL_AUDIT_EVENTS.has(eventType)) {
              return false;
            }

            if (
              eventType === 'PUBLISHER_DECIDED' ||
              eventType === 'SYSTEM_DECIDED' ||
              eventType === 'EXPERT_DECIDED'
            ) {
              const outcome = String(parsed.outcome || '').toUpperCase();
              const approvedFlag = parsed.approved === true;
              if (outcome && outcome !== 'APPROVED' && !approvedFlag) {
                return false;
              }
            }

            return true;
          });

          // Step 2: deduplicate — one entry per suggestion, best by priority then recency.
          const bestBySuggestion = new Map<string, typeof candidates[0]>();
          for (const log of candidates) {
            const parsed = this.parseAuditDetails(log.details);
            const eventType = String(parsed.eventType || log.action || '').toUpperCase();
            const currentPriority = AUDIT_EVENT_PRIORITY[eventType] ?? 99;

            const existing = bestBySuggestion.get(log.suggestionId);
            if (!existing) {
              bestBySuggestion.set(log.suggestionId, log);
            } else {
              const existingParsed = this.parseAuditDetails(existing.details);
              const existingEventType = String(existingParsed.eventType || existing.action || '').toUpperCase();
              const existingPriority = AUDIT_EVENT_PRIORITY[existingEventType] ?? 99;

              if (
                currentPriority < existingPriority ||
                (currentPriority === existingPriority && log.timestamp > existing.timestamp)
              ) {
                bestBySuggestion.set(log.suggestionId, log);
              }
            }
          }

          // Re-sort by timestamp desc (the map iteration order reflects insertion, not time).
          return Array.from(bestBySuggestion.values())
            .sort((a, b) => b.timestamp.getTime() - a.timestamp.getTime());
        })()
      : allLogs;

    const start = (page - 1) * limit;
    const rows = filteredLogs.slice(start, start + limit);
    const hasMore = filteredLogs.length > start + limit;
    const displayCache = new Map<string, { entityLabel: string; entityName: string; entityImageUrl?: string | null }>();

    const items: GovernanceAuditFeedEntry[] = await Promise.all(
      rows.map(async (log) => {
        const suggestion = suggestionMap.get(log.suggestionId);
        const parsed = this.parseAuditDetails(log.details);
        const actorType = String(parsed.actorType || 'SYSTEM');
        const decisionSource = String(parsed.decisionSource || 'AUTOMATED_RULE');
        const actorRaw = String(log.actor || 'SYSTEM');
        const actorIdResolved = this.resolveCentralAuditActorId(actorRaw, actorType as GovernanceAuditActorType);

        const fallbackSuggestion = {
          id: log.suggestionId,
          status: 'UNKNOWN',
          entityType: 'UNKNOWN',
          entityId: 'UNKNOWN',
          fieldName: 'unknown',
          oldValue: null,
          newValue: null,
        };
        const resolvedSuggestion = suggestion || fallbackSuggestion;

        let display = displayCache.get(log.suggestionId);
        if (!display) {
          display = suggestion
            ? await this.resolveSuggestionDisplay(suggestion)
            : { entityLabel: 'Entidad', entityName: String(log.suggestionId), entityImageUrl: null };
          displayCache.set(log.suggestionId, display);
        }

        return {
          Id: log.id,
          SuggestionId: log.suggestionId,
          Timestamp: log.timestamp.toISOString(),
          EventType: String(parsed.eventType || log.action),
          Action: log.action,
          Actor: {
            Id: actorIdResolved,
            Raw: actorRaw,
            Type: actorType,
            DecisionSource: decisionSource,
          },
          Suggestion: {
            Id: resolvedSuggestion.id,
            Status: String(resolvedSuggestion.status),
            EntityType: String(resolvedSuggestion.entityType),
            EntityId: String(resolvedSuggestion.entityId),
            FieldName: String(resolvedSuggestion.fieldName),
            OldValue: resolvedSuggestion.oldValue ?? null,
            NewValue: resolvedSuggestion.newValue ?? null,
            EntityLabel: display.entityLabel,
            EntityName: display.entityName,
            EntityImageUrl: display.entityImageUrl ?? null,
          },
          Details: parsed,
        };
      }),
    );

    return {
      Items: items,
      Page: page,
      Limit: limit,
      HasMore: hasMore,
    };
  }

  /**
   * Vote on a suggestion.
   *
   * Behaviour differs by stage:
   *   PENDING_PUBLISHER → only the publisher can act; single vote is final.
   *   PENDING_COMMUNITY / OPEN (legacy) → eligible owners vote; threshold decides.
   *
   * Step 5: each vote triggers threshold evaluation.
   */
  async voteOnSuggestion(
    suggestionId: string,
    voterId: string,
    voteData: CreateGovernanceVoteDto,
  ): Promise<any> {
    const suggestion = await this.prisma.suggestion.findUnique({
      where: { id: suggestionId },
      select: {
        id: true,
        proposedBy: true,
        status: true,
        entityType: true,
        tableName: true,
        fieldName: true,
        entityId: true,
        oldValue: true,
        newValue: true,
        votesApprove: true,
        votesReject: true,
      },
    });

    if (!suggestion) {
      throw new NotFoundException(`Suggestion not found`);
    }

    const votableStatuses: GovernanceSuggestionStatus[] = [
      GovernanceSuggestionStatus.OPEN,
      GovernanceSuggestionStatus.PENDING_PUBLISHER,
      GovernanceSuggestionStatus.PENDING_COMMUNITY,
    ];
    if (!votableStatuses.includes(suggestion.status as GovernanceSuggestionStatus)) {
      throw new BadRequestException(`Suggestion is no longer open for voting`);
    }

    if (suggestion.proposedBy === voterId) {
      throw new ForbiddenException('The creator cannot vote on their own suggestion');
    }

    const existingVote = await this.prisma.suggestionVote.findUnique({
      where: {
        suggestionId_voterId: {
          suggestionId,
          voterId,
        },
      },
      select: { id: true },
    });
    if (existingVote) {
      throw new ForbiddenException('User has already voted on this suggestion');
    }

    // ── PUBLISHER STAGE ──────────────────────────────────────────────────────
    if (suggestion.status === GovernanceSuggestionStatus.PENDING_PUBLISHER) {
      const audience = await this.resolveAudienceForSuggestion(suggestion);
      if (audience.publisherReviewerId !== voterId) {
        throw new ForbiddenException('Only the publisher can decide at this stage');
      }

      const approved = voteData.VoteType === GovernanceVoteType.APPROVE;
      const newStatus = approved
        ? GovernanceSuggestionStatus.APPROVED
        : GovernanceSuggestionStatus.REJECTED;

      // Record the vote
      const vote = await this.prisma.suggestionVote.create({
        data: { suggestionId, voterId, voteType: voteData.VoteType, reasoning: voteData.Reasoning },
      });

      // Close immediately (publisher decision is final)
      await this.closeSuggestion(
        {
          ...suggestion,
          votesApprove: approved ? 1 : 0,
          votesReject: approved ? 0 : 1,
        },
        newStatus,
        approved ? null : 'Rechazado por el publisher',
        {
          actor: voterId,
          actorType: 'PUBLISHER',
          decisionSource: 'PUBLISHER_REVIEW',
          closureReason: 'PUBLISHER_FINAL_DECISION',
        },
      );

      await this.writeGovernanceAuditEntry({
        suggestionId,
        eventType: 'PUBLISHER_DECIDED',
        actor: voterId,
        actorType: 'PUBLISHER',
        decisionSource: 'PUBLISHER_REVIEW',
        details: {
          decision: voteData.VoteType,
          status: newStatus,
        },
      });

      this.logger.log(`Suggestion ${suggestionId} decided by publisher: ${newStatus}`);
      return { success: true, vote, status: newStatus };
    }

    // ── COMMUNITY VOTING STAGE ───────────────────────────────────────────────
    const audience = await this.resolveAudienceForSuggestion(suggestion);

    // Legacy OPEN: if publisher still exists and voter is the publisher → publisher decides
    if (
      suggestion.status === GovernanceSuggestionStatus.OPEN &&
      audience.publisherReviewerId === voterId
    ) {
      // Same logic as PENDING_PUBLISHER
      const approved = voteData.VoteType === GovernanceVoteType.APPROVE;
      const newStatus = approved
        ? GovernanceSuggestionStatus.APPROVED
        : GovernanceSuggestionStatus.REJECTED;

      const vote = await this.prisma.suggestionVote.create({
        data: { suggestionId, voterId, voteType: voteData.VoteType, reasoning: voteData.Reasoning },
      });

      await this.closeSuggestion(
        {
          ...suggestion,
          votesApprove: approved ? 1 : 0,
          votesReject: approved ? 0 : 1,
        },
        newStatus,
        approved ? null : 'Rechazado por el publisher',
        {
          actor: voterId,
          actorType: 'PUBLISHER',
          decisionSource: 'PUBLISHER_REVIEW',
          closureReason: 'PUBLISHER_FINAL_DECISION',
        },
      );

      await this.writeGovernanceAuditEntry({
        suggestionId,
        eventType: 'PUBLISHER_DECIDED',
        actor: voterId,
        actorType: 'PUBLISHER',
        decisionSource: 'PUBLISHER_REVIEW',
        details: {
          decision: voteData.VoteType,
          status: newStatus,
        },
      });

      return { success: true, vote, status: newStatus };
    }

    if (!audience.eligibleVoterIds.has(voterId)) {
      throw new ForbiddenException('User is not eligible to vote for this suggestion');
    }

    try {
      const vote = await this.prisma.suggestionVote.create({
        data: { suggestionId, voterId, voteType: voteData.VoteType, reasoning: voteData.Reasoning },
      });

      const voteCount = {
        approve:
          suggestion.votesApprove + (voteData.VoteType === GovernanceVoteType.APPROVE ? 1 : 0),
        reject:
          suggestion.votesReject + (voteData.VoteType === GovernanceVoteType.REJECT ? 1 : 0),
      };

      await this.prisma.suggestion.update({
        where: { id: suggestionId },
        data: { votesApprove: voteCount.approve, votesReject: voteCount.reject },
      });

      await this.writeGovernanceAuditEntry({
        suggestionId,
        eventType: 'VOTE_RECORDED',
        actor: voterId,
        actorType: 'COMMUNITY',
        decisionSource: 'COMMUNITY_VOTE',
        details: {
          voteType: voteData.VoteType,
          voteReasoning: voteData.Reasoning ?? null,
          votesApprove: voteCount.approve,
          votesReject: voteCount.reject,
        },
      });

      // Step 5: each vote triggers threshold evaluation
      await this.evaluateCommunityVote(suggestionId);

      return { success: true, vote };
    } catch (err) {
      this.logger.error('Error voting:', err);
      throw new BadRequestException('Failed to record vote');
    }
  }

  /**
   * Evaluate community vote results after each vote.
   * Applies APPROVE or REJECT based on threshold.
   * Step 5: runs after every community vote.
   */
  async evaluateCommunityVote(suggestionId: string): Promise<void> {
    const suggestion = await this.prisma.suggestion.findUnique({
      where: { id: suggestionId },
    });

    if (!suggestion) return;

    const votableStatuses: GovernanceSuggestionStatus[] = [
      GovernanceSuggestionStatus.OPEN,
      GovernanceSuggestionStatus.PENDING_COMMUNITY,
    ];
    if (!votableStatuses.includes(suggestion.status as GovernanceSuggestionStatus)) return;

    const config = await this.getGovernanceConfig();
    const audience = await this.resolveAudienceForSuggestion(suggestion);
    const audienceSize = Math.max(1, audience.eligibleVoterIds.size + 1); // +1 implicit creator approve
    const totalVotes = suggestion.votesApprove + suggestion.votesReject + 1; // creator implicit approve

    if (totalVotes < config.voteMinimumRequired && totalVotes < audienceSize) return;

    const approvalPercentage = ((suggestion.votesApprove + 1) / totalVotes) * 100;
    const rejectionPercentage = (suggestion.votesReject / totalVotes) * 100;

    // Threshold reached for approval
    if (approvalPercentage >= config.voteThresholdPercentage) {
      await this.writeGovernanceAuditEntry({
        suggestionId,
        eventType: 'COMMUNITY_THRESHOLD_REACHED',
        actor: 'SYSTEM',
        actorType: 'SYSTEM',
        decisionSource: 'COMMUNITY_VOTE',
        details: {
          decision: 'APPROVED',
          approvalPercentage,
          rejectionPercentage,
          threshold: config.voteThresholdPercentage,
          totalVotes,
          audienceSize,
        },
      });

      await this.closeSuggestion(suggestion, GovernanceSuggestionStatus.APPROVED, null, {
        actor: 'SYSTEM',
        actorType: 'SYSTEM',
        decisionSource: 'COMMUNITY_VOTE',
        closureReason: 'COMMUNITY_APPROVAL_THRESHOLD',
      });
      return;
    }

    // Threshold reached for rejection (inverted – enough votes against)
    if (rejectionPercentage >= config.voteRejectionThresholdPercentage) {
      await this.closeSuggestion(
        suggestion,
        GovernanceSuggestionStatus.REJECTED,
        `Aprobación: ${approvalPercentage.toFixed(1)}% (${suggestion.votesApprove}/${totalVotes} votos)`,
        {
          actor: 'SYSTEM',
          actorType: 'SYSTEM',
          decisionSource: 'COMMUNITY_VOTE',
          closureReason: 'COMMUNITY_REJECTION_THRESHOLD',
        },
      );
      return;
    }

    // If everyone already voted and no threshold won, close as rejected.
    if (totalVotes >= audienceSize) {
      await this.closeSuggestion(
        suggestion,
        GovernanceSuggestionStatus.REJECTED,
        `Cierre por votación completa sin umbral suficiente (sí=${approvalPercentage.toFixed(1)}%, no=${rejectionPercentage.toFixed(1)}%)`,
        {
          actor: 'SYSTEM',
          actorType: 'SYSTEM',
          decisionSource: 'COMMUNITY_VOTE',
          closureReason: 'COMMUNITY_FULL_VOTE_NO_THRESHOLD',
        },
      );
      return;
    }

    // No threshold reached yet → wait for more votes or expiry
    this.logger.debug(
      `Suggestion ${suggestionId}: ${approvalPercentage.toFixed(1)}% approval, waiting for more votes`,
    );
  }

  // ── NEW STAGE TRANSITION METHODS ──────────────────────────────────────────

  /**
   * Step 6 (automatics daily job): escalate expired community votes to PENDING_SYSTEM.
   * Returns the count of escalated suggestions.
   */
  async escalateExpiredToSystem(
    expiryMinutes?: number,
    legacyExpiryDays?: number,
  ): Promise<number> {
    const result = await this.reconcileSuggestionLifecycle({
      communityExpiryMinutes: expiryMinutes,
      legacyCommunityExpiryDays: legacyExpiryDays,
    });
    return result.communityToSystem;
  }

  async reconcileSuggestionLifecycle(options?: {
    communityExpiryMinutes?: number;
    systemReviewExpiryMinutes?: number;
    expertReviewExpiryMinutes?: number;
    legacyCommunityExpiryDays?: number;
  }): Promise<{
    communityToSystem: number;
    systemToExpert: number;
    expertClosedRejected: number;
  }> {
    const config = await this.getGovernanceConfig();

    const communityExpiryMinutes = Number.isFinite(Number(options?.communityExpiryMinutes))
      && Number(options?.communityExpiryMinutes) > 0
      ? Math.floor(Number(options?.communityExpiryMinutes))
      : Number.isFinite(Number(options?.legacyCommunityExpiryDays))
        && Number(options?.legacyCommunityExpiryDays) > 0
        ? Math.floor(Number(options?.legacyCommunityExpiryDays) * 24 * 60)
        : config.suggestionExpiryMinutes;

    const systemReviewExpiryMinutes = Number.isFinite(Number(options?.systemReviewExpiryMinutes))
      && Number(options?.systemReviewExpiryMinutes) > 0
      ? Math.floor(Number(options?.systemReviewExpiryMinutes))
      : config.systemReviewExpiryMinutes;

    const expertReviewExpiryMinutes = Number.isFinite(Number(options?.expertReviewExpiryMinutes))
      && Number(options?.expertReviewExpiryMinutes) > 0
      ? Math.floor(Number(options?.expertReviewExpiryMinutes))
      : config.expertReviewExpiryMinutes;

    const communityToSystem = await this.escalateExpiredCommunityToSystem(communityExpiryMinutes);
    const systemToExpert = await this.escalateExpiredSystemToExpert(systemReviewExpiryMinutes);
    const expertClosedRejected = await this.closeExpiredExpertReview(expertReviewExpiryMinutes);

    this.logger.log(
      `Lifecycle reconciliation complete: community->system=${communityToSystem}, system->expert=${systemToExpert}, expert->rejected=${expertClosedRejected}`,
    );

    return {
      communityToSystem,
      systemToExpert,
      expertClosedRejected,
    };
  }

  private async escalateExpiredCommunityToSystem(expiryMinutes: number): Promise<number> {
    const cutoff = new Date();
    cutoff.setMinutes(cutoff.getMinutes() - expiryMinutes);

    const candidates = await this.prisma.suggestion.findMany({
      where: {
        status: {
          in: [
            GovernanceSuggestionStatus.PENDING_COMMUNITY as any,
            GovernanceSuggestionStatus.OPEN as any,
          ],
        },
        createdAt: { lte: cutoff },
        closedAt: null,
      },
      select: {
        id: true,
        entityId: true,
        createdAt: true,
        status: true,
        proposedBy: true,
        entityType: true,
        fieldName: true,
        oldValue: true,
        newValue: true,
      },
    });

    const enteredAtMap = await this.getLatestAuditTimestampByAction(
      candidates.map((s) => s.id),
      'ROUTED_TO_COMMUNITY',
    );
    const expired = candidates.filter((s) => {
      const enteredAt = enteredAtMap.get(s.id) ?? s.createdAt;
      return enteredAt <= cutoff;
    });

    if (!expired.length) return 0;

    for (const s of expired) {
      assertGovernanceSuggestionTransition(
        s.status as GovernanceSuggestionStatus,
        GovernanceSuggestionStatus.PENDING_SYSTEM,
      );
    }

    const ids = expired.map((s) => s.id);
    const detailsBase = { eventType: 'ESCALATED_TO_SYSTEM', actorType: 'AUTOMATICS', decisionSource: 'AUTOMATED_RULE' };

    await this.prisma.$transaction([
      this.prisma.suggestion.updateMany({
        where: { id: { in: ids } },
        data: { status: GovernanceSuggestionStatus.PENDING_SYSTEM },
      }),
      this.prisma.governanceAuditLog.createMany({
        data: expired.map((s) => ({
          suggestionId: s.id,
          action: 'ESCALATED_TO_SYSTEM',
          actor: 'AUTOMATICS',
          details: JSON.stringify({ ...detailsBase, reason: 'COMMUNITY_VOTE_EXPIRED', expiryMinutes, fromStatus: s.status, toStatus: GovernanceSuggestionStatus.PENDING_SYSTEM }),
        })),
      }),
    ]);
    try {
      await this.prisma.auditLog.createMany({
        data: expired.map((s) => ({
          actorId: null,
          action: 'GOVERNANCE_ESCALATED_TO_SYSTEM',
          entity: 'Suggestion',
          entityId: s.id,
          metadata: { domain: 'governance', ...detailsBase, actorRaw: 'AUTOMATICS', details: { reason: 'COMMUNITY_VOTE_EXPIRED', expiryMinutes, fromStatus: s.status, toStatus: GovernanceSuggestionStatus.PENDING_SYSTEM } },
        })),
      });
    } catch (auditErr) {
      this.logger.warn('[escalateCommunityExpired] Central AuditLog write failed (non-fatal):', auditErr);
    }

    this.dispatchLifecycleDigestNotificationInBackground(
      expired,
      NotificationType.SUGGESTION_ESCALATED_SYSTEM,
      (count) => count > 1
        ? `Se escalaron ${count} sugerencias a revisión del sistema`
        : 'Sugerencia escalada a revisión del sistema',
      (count, sample) => count > 1
        ? `La votación expiró en ${count} sugerencias. Revisa su estado en Governance.`
        : `La votacion de comunidad expiro para ${this.buildLifecycleSubjectWithField(sample)}. Se elevo a revision del sistema.`,
      'SUGGESTION_ESCALATED_SYSTEM',
    );

    return expired.length;
  }

  private async escalateExpiredSystemToExpert(expiryMinutes: number): Promise<number> {
    const cutoff = new Date();
    cutoff.setMinutes(cutoff.getMinutes() - expiryMinutes);

    const candidates = await this.prisma.suggestion.findMany({
      where: {
        status: GovernanceSuggestionStatus.PENDING_SYSTEM as any,
        createdAt: { lte: cutoff },
        closedAt: null,
      },
      select: {
        id: true,
        entityId: true,
        createdAt: true,
        status: true,
        proposedBy: true,
        entityType: true,
        fieldName: true,
        oldValue: true,
        newValue: true,
      },
    });

    const enteredAtMap = await this.getLatestAuditTimestampByAction(
      candidates.map((s) => s.id),
      'ESCALATED_TO_SYSTEM',
    );
    const expired = candidates.filter((s) => {
      const enteredAt = enteredAtMap.get(s.id) ?? s.createdAt;
      return enteredAt <= cutoff;
    });

    if (!expired.length) return 0;

    for (const s of expired) {
      assertGovernanceSuggestionTransition(
        s.status as GovernanceSuggestionStatus,
        GovernanceSuggestionStatus.PENDING_EXPERT,
      );
    }

    const ids = expired.map((s) => s.id);
    const detailsBase = { eventType: 'ESCALATED_TO_EXPERT', actorType: 'AUTOMATICS', decisionSource: 'AUTOMATED_RULE' };
    const phaseDetails = { reason: 'SYSTEM_REVIEW_EXPIRED', expiryMinutes, fromStatus: GovernanceSuggestionStatus.PENDING_SYSTEM, toStatus: GovernanceSuggestionStatus.PENDING_EXPERT };

    await this.prisma.$transaction([
      this.prisma.suggestion.updateMany({
        where: { id: { in: ids } },
        data: { status: GovernanceSuggestionStatus.PENDING_EXPERT },
      }),
      this.prisma.governanceAuditLog.createMany({
        data: expired.map((s) => ({
          suggestionId: s.id,
          action: 'ESCALATED_TO_EXPERT',
          actor: 'AUTOMATICS',
          details: JSON.stringify({ ...detailsBase, ...phaseDetails }),
        })),
      }),
    ]);
    try {
      await this.prisma.auditLog.createMany({
        data: expired.map((s) => ({
          actorId: null,
          action: 'GOVERNANCE_ESCALATED_TO_EXPERT',
          entity: 'Suggestion',
          entityId: s.id,
          metadata: { domain: 'governance', ...detailsBase, actorRaw: 'AUTOMATICS', details: phaseDetails },
        })),
      });
    } catch (auditErr) {
      this.logger.warn('[escalateSystemExpired] Central AuditLog write failed (non-fatal):', auditErr);
    }

    this.dispatchLifecycleDigestNotificationInBackground(
      expired,
      NotificationType.SUGGESTION_ESCALATED_EXPERT,
      (count) => count > 1
        ? `Se escalaron ${count} sugerencias a revisión de experto`
        : 'Sugerencia escalada a revisión de experto',
      (count, sample) => count > 1
        ? `La revisión del sistema expiró en ${count} sugerencias. Revisa su estado en Governance.`
        : `La revision del sistema expiro para ${this.buildLifecycleSubjectWithField(sample)}. Se elevo a revision experta.`,
      'SUGGESTION_ESCALATED_EXPERT',
    );

    return expired.length;
  }

  private async closeExpiredExpertReview(expiryMinutes: number): Promise<number> {
    const cutoff = new Date();
    cutoff.setMinutes(cutoff.getMinutes() - expiryMinutes);

    const candidates = await this.prisma.suggestion.findMany({
      where: {
        status: GovernanceSuggestionStatus.PENDING_EXPERT as any,
        createdAt: { lte: cutoff },
        closedAt: null,
      },
      select: {
        id: true,
        entityId: true,
        createdAt: true,
        status: true,
        proposedBy: true,
        entityType: true,
        tableName: true,
        fieldName: true,
        oldValue: true,
        newValue: true,
        votesApprove: true,
        votesReject: true,
      },
    });

    const enteredAtMap = await this.getLatestAuditTimestampByAction(
      candidates.map((s) => s.id),
      'ESCALATED_TO_EXPERT',
    );
    const expired = candidates.filter((s) => {
      const enteredAt = enteredAtMap.get(s.id) ?? s.createdAt;
      return enteredAt <= cutoff;
    });

    if (!expired.length) return 0;

    const closedAt = new Date();
    const rejectionReason = 'Rechazado automáticamente: expiró revisión de experto';
    const closureDetailsBase = { eventType: 'SUGGESTION_CLOSED', actorType: 'AUTOMATICS', decisionSource: 'AUTOMATED_RULE' };
    const expertDetailsBase = { eventType: 'EXPERT_DECIDED', actorType: 'AUTOMATICS', decisionSource: 'AUTOMATED_RULE' };

    await this.prisma.$transaction([
      ...expired.map((s) =>
        this.prisma.suggestion.update({
          where: { id: s.id },
          data: {
            status: GovernanceSuggestionStatus.REJECTED,
            closedAt,
            appliedAt: null,
            votesApprove: s.votesApprove,
            votesReject: s.votesReject,
            reasonRejection: rejectionReason,
          },
        }),
      ),
      this.prisma.governanceAuditLog.createMany({
        data: [
          ...expired.map((s) => ({
            suggestionId: s.id,
            action: 'SUGGESTION_CLOSED',
            actor: 'AUTOMATICS',
            details: JSON.stringify({ ...closureDetailsBase, status: GovernanceSuggestionStatus.REJECTED, approved: false, rejectionReason, closureReason: 'EXPERT_REVIEW_EXPIRED', votesApprove: s.votesApprove, votesReject: s.votesReject }),
          })),
          ...expired.map((s) => ({
            suggestionId: s.id,
            action: 'EXPERT_DECIDED',
            actor: 'AUTOMATICS',
            details: JSON.stringify({ ...expertDetailsBase, decision: GovernanceSuggestionStatus.REJECTED, reasoning: 'EXPERT_REVIEW_EXPIRED', expiryMinutes }),
          })),
        ],
      }),
    ]);
    try {
      await this.prisma.auditLog.createMany({
        data: [
          ...expired.map((s) => ({
            actorId: null,
            action: 'GOVERNANCE_SUGGESTION_CLOSED',
            entity: 'Suggestion',
            entityId: s.id,
            metadata: { domain: 'governance', ...closureDetailsBase, actorRaw: 'AUTOMATICS', details: { status: GovernanceSuggestionStatus.REJECTED, approved: false, rejectionReason, closureReason: 'EXPERT_REVIEW_EXPIRED' } },
          })),
          ...expired.map((s) => ({
            actorId: null,
            action: 'GOVERNANCE_EXPERT_DECIDED',
            entity: 'Suggestion',
            entityId: s.id,
            metadata: { domain: 'governance', ...expertDetailsBase, actorRaw: 'AUTOMATICS', details: { decision: GovernanceSuggestionStatus.REJECTED, reasoning: 'EXPERT_REVIEW_EXPIRED', expiryMinutes } },
          })),
        ],
      });
    } catch (auditErr) {
      this.logger.warn('[escalateExpertExpired] Central AuditLog write failed (non-fatal):', auditErr);
    }

    this.dispatchLifecycleDigestNotificationInBackground(
      expired,
      NotificationType.SUGGESTION_REJECTED,
      (count, sample) => count > 1
        ? `Se cerraron ${count} sugerencias sin aprobación por expiración experta`
        : `Sugerencia rechazada: ${sample.fieldName}`,
      (count, sample) => count > 1
        ? `La revisión de experto expiró en ${count} sugerencias y fueron rechazadas automáticamente.`
        : `La revision experta expiro para ${this.buildLifecycleSubjectWithField(sample)}. La propuesta fue rechazada por expiracion.`,
      NotificationType.SUGGESTION_REJECTED,
    );

    return expired.length;
  }
  private async getLatestAuditTimestampByAction(
    suggestionIds: string[],
    action: string,
  ): Promise<Map<string, Date>> {
    const map = new Map<string, Date>();
    if (!suggestionIds.length) return map;

    const logs = await this.prisma.governanceAuditLog.findMany({
      where: {
        suggestionId: { in: suggestionIds },
        action,
      },
      select: {
        suggestionId: true,
        timestamp: true,
      },
      orderBy: { timestamp: 'desc' },
    });

    for (const log of logs) {
      if (!map.has(log.suggestionId)) {
        map.set(log.suggestionId, log.timestamp);
      }
    }

    return map;
  }

  /**
   * Step 6 cont.: Collexionis collaborator decides on a PENDING_SYSTEM suggestion.
   * decision: 'APPROVE' | 'REJECT' | 'ESCALATE_EXPERT'
   */
  async systemDecide(
    suggestionId: string,
    actorId: string,
    decision: 'APPROVE' | 'REJECT' | 'ESCALATE_EXPERT',
    reasoning?: string,
  ): Promise<void> {
    const suggestion = await this.prisma.suggestion.findUnique({ where: { id: suggestionId } });
    if (!suggestion) throw new NotFoundException(`Suggestion not found`);

    if (suggestion.status !== GovernanceSuggestionStatus.PENDING_SYSTEM) {
      throw new BadRequestException(`Suggestion is not in PENDING_SYSTEM state`);
    }

    if (decision === 'ESCALATE_EXPERT') {
      assertGovernanceSuggestionTransition(
        suggestion.status as GovernanceSuggestionStatus,
        GovernanceSuggestionStatus.PENDING_EXPERT,
      );
      await this.prisma.suggestion.update({
        where: { id: suggestionId },
        data: { status: GovernanceSuggestionStatus.PENDING_EXPERT },
      });

      await this.dispatchNotificationEvent({
        recipientIds: [suggestion.proposedBy],
        type: NotificationType.SUGGESTION_ESCALATED_EXPERT,
        title: 'Sugerencia escalada a revisión de experto',
        body: `Un experto revisará tu sugerencia en ${suggestion.entityType} (${suggestion.fieldName})`,
        actionUrl: `/governance/suggestions/${suggestionId}`,
        suggestionId,
        pushData: { type: 'SUGGESTION_ESCALATED_EXPERT', suggestionId },
      });

      await this.writeGovernanceAuditEntry({
        suggestionId,
        eventType: 'ESCALATED_TO_EXPERT',
        actor: actorId,
        actorType: 'COLLABORATOR',
        decisionSource: 'SYSTEM_REVIEW',
        details: {
          reasoning: reasoning ?? null,
          fromStatus: GovernanceSuggestionStatus.PENDING_SYSTEM,
          toStatus: GovernanceSuggestionStatus.PENDING_EXPERT,
        },
      });
      return;
    }

    const newStatus =
      decision === 'APPROVE'
        ? GovernanceSuggestionStatus.APPROVED
        : GovernanceSuggestionStatus.REJECTED;

    await this.closeSuggestion(
      suggestion,
      newStatus,
      decision === 'REJECT' ? (reasoning ?? 'Rechazado por Collexionis') : null,
      {
        actor: actorId,
        actorType: 'COLLABORATOR',
        decisionSource: 'SYSTEM_REVIEW',
        closureReason: decision === 'APPROVE' ? 'SYSTEM_APPROVED' : 'SYSTEM_REJECTED',
      },
    );

    await this.writeGovernanceAuditEntry({
      suggestionId,
      eventType: 'SYSTEM_DECIDED',
      actor: actorId,
      actorType: 'COLLABORATOR',
      decisionSource: 'SYSTEM_REVIEW',
      details: {
        decision: newStatus,
        reasoning: reasoning ?? null,
      },
    });
  }

  /**
   * Step 7: Expert makes the final decision on a PENDING_EXPERT suggestion.
   */
  async expertDecide(
    suggestionId: string,
    actorId: string,
    decision: 'APPROVE' | 'REJECT',
    reasoning?: string,
  ): Promise<void> {
    const suggestion = await this.prisma.suggestion.findUnique({ where: { id: suggestionId } });
    if (!suggestion) throw new NotFoundException(`Suggestion not found`);

    if (suggestion.status !== GovernanceSuggestionStatus.PENDING_EXPERT) {
      throw new BadRequestException(`Suggestion is not in PENDING_EXPERT state`);
    }

    const newStatus =
      decision === 'APPROVE'
        ? GovernanceSuggestionStatus.APPROVED
        : GovernanceSuggestionStatus.REJECTED;

    await this.closeSuggestion(
      suggestion,
      newStatus,
      decision === 'REJECT' ? (reasoning ?? 'Rechazado por el experto') : null,
      {
        actor: actorId,
        actorType: 'EXPERT',
        decisionSource: 'EXPERT_REVIEW',
        closureReason: decision === 'APPROVE' ? 'EXPERT_APPROVED' : 'EXPERT_REJECTED',
      },
    );

    await this.writeGovernanceAuditEntry({
      suggestionId,
      eventType: 'EXPERT_DECIDED',
      actor: actorId,
      actorType: 'EXPERT',
      decisionSource: 'EXPERT_REVIEW',
      details: {
        decision: newStatus,
        reasoning: reasoning ?? null,
      },
    });
  }

  /** Get all suggestions in PENDING_SYSTEM state (for Collexionis admin panel). */
  async getSystemReviewQueue(options?: { page?: number; limit?: number }): Promise<GovernanceSuggestionResponseDto[]> {
    const page = options?.page && options.page > 0 ? Math.floor(options.page) : 1;
    const limit = Math.max(1, Math.min(200, Math.floor(options?.limit || 100)));
    const suggestions = await this.prisma.suggestion.findMany({
      where: { status: GovernanceSuggestionStatus.PENDING_SYSTEM as any },
      orderBy: { createdAt: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return suggestions.map((s) => this.toResponseDto(s));
  }

  /** Get all suggestions in PENDING_EXPERT state (for expert panel). */
  async getExpertReviewQueue(options?: { page?: number; limit?: number }): Promise<GovernanceSuggestionResponseDto[]> {
    const page = options?.page && options.page > 0 ? Math.floor(options.page) : 1;
    const limit = Math.max(1, Math.min(200, Math.floor(options?.limit || 100)));
    const suggestions = await this.prisma.suggestion.findMany({
      where: { status: GovernanceSuggestionStatus.PENDING_EXPERT as any },
      orderBy: { createdAt: 'asc' },
      skip: (page - 1) * limit,
      take: limit,
    });
    return suggestions.map((s) => this.toResponseDto(s));
  }

  // ── PRIVATE HELPERS ───────────────────────────────────────────────────────

  /** Shared logic for closing a suggestion and notifying the proposer. */
  private async closeSuggestion(
    suggestion: {
      id: string;
      status?: string;
      proposedBy: string;
      entityType: string;
      tableName: string;
      fieldName: string;
      entityId: string;
      oldValue?: string | null;
      newValue?: string | null;
      votesApprove: number;
      votesReject: number;
    },
    newStatus:
      | GovernanceSuggestionStatus.APPROVED
      | GovernanceSuggestionStatus.REJECTED,
    rejectionReason: string | null,
    auditContext?: {
      actor: string;
      actorType: GovernanceAuditActorType;
      decisionSource: GovernanceAuditDecisionSource;
      closureReason?: string;
    },
  ): Promise<void> {
    const approved = newStatus === GovernanceSuggestionStatus.APPROVED;
    const actor = auditContext?.actor || 'SYSTEM';
    const actorType = auditContext?.actorType || 'SYSTEM';
    const decisionSource = auditContext?.decisionSource || 'AUTOMATED_RULE';

    if (suggestion.status) {
      assertGovernanceSuggestionTransition(
        suggestion.status as GovernanceSuggestionStatus,
        newStatus,
      );
    }

    if (approved) {
      await this.applyApprovedSuggestionChange(suggestion);
      await this.writeGovernanceAuditEntry({
        suggestionId: suggestion.id,
        eventType: 'CHANGE_APPLIED',
        actor,
        actorType,
        decisionSource,
        details: {
          entityType: suggestion.entityType,
          entityId: suggestion.entityId,
          fieldName: suggestion.fieldName,
          oldValue: suggestion.oldValue ?? null,
          newValue: suggestion.newValue ?? null,
        },
      });
    } else if (String(suggestion.fieldName || '').trim() === CREATION_FIELD_NAME) {
      // Creation suggestion rejected: flip the wiki entity's
      // suggestionStatus to REJECTED so it stops appearing as pending.
      await this.applyWikiCreationDecision(
        suggestion.entityType as GovernanceEntityType,
        suggestion.entityId,
        'REJECTED',
      );
    }

    await this.prisma.suggestion.update({
      where: { id: suggestion.id },
      data: {
        status: newStatus,
        closedAt: new Date(),
        appliedAt: approved ? new Date() : null,
        votesApprove: suggestion.votesApprove,
        votesReject: suggestion.votesReject,
        reasonRejection: rejectionReason,
      },
    });

    await this.writeGovernanceAuditEntry({
      suggestionId: suggestion.id,
      eventType: 'SUGGESTION_CLOSED',
      actor,
      actorType,
      decisionSource,
      details: {
        status: newStatus,
        approved,
        rejectionReason,
        closureReason: auditContext?.closureReason || null,
        votesApprove: suggestion.votesApprove,
        votesReject: suggestion.votesReject,
      },
    });

    const notificationType = approved
      ? NotificationType.SUGGESTION_APPROVED
      : NotificationType.SUGGESTION_REJECTED;

    const totalVotes = suggestion.votesApprove + suggestion.votesReject + 1;
    const approvalPct =
      totalVotes > 0
        ? (((suggestion.votesApprove + 1) / totalVotes) * 100).toFixed(1)
        : null;

    const display = await this.resolveSuggestionDisplay(suggestion);

    await this.dispatchNotificationEvent({
      recipientIds: [suggestion.proposedBy],
      type: notificationType,
      title: `Sugerencia ${approved ? 'aprobada' : 'rechazada'}: ${display.entityName}`,
      body: approvalPct
        ? `${display.entityLabel} · ${this.humanizeFieldName(suggestion.fieldName)} · ${approvalPct}% sí (${suggestion.votesApprove + 1}/${totalVotes})`
        : `${display.entityLabel} · ${this.humanizeFieldName(suggestion.fieldName)} fue ${approved ? 'aprobada' : 'rechazada'}`,
      actionUrl: `/governance/suggestions/${suggestion.id}`,
      suggestionId: suggestion.id,
      pushData: { type: notificationType, suggestionId: suggestion.id },
    });

    this.logger.log(`Suggestion ${suggestion.id} closed: ${newStatus}`);
  }

  /**
   * Notify all relevant parties of a suggestion.
   *
   * Governance is intentionally domain-agnostic: it governs suggestions,
   * votes, status transitions, and audit traces, but it does not own the
   * source data of catalog/template domains.
   */
  private async notifyEligibleVotersOfSuggestion(
    suggestion: any,
    notificationType: NotificationType,
  ): Promise<void> {
    try {
      const display = await this.resolveSuggestionDisplay(suggestion);
      const audience = await this.resolveAudienceForSuggestion(suggestion);
      const recipientIds = Array.from(audience.eligibleVoterIds).filter(
        (recipientId) => recipientId && recipientId !== suggestion.proposedBy,
      );

      if (!recipientIds.length) {
        this.logger.debug(`No eligible voters found for suggestion ${suggestion.id}`);
        return;
      }

      await this.dispatchNotificationEvent({
        recipientIds,
        type: notificationType,
        title: `Nueva sugerencia para votar: ${display.entityName}`,
        body: `${display.entityLabel} · ${this.humanizeFieldName(suggestion.fieldName)} · ${String(suggestion.oldValue || 'Sin valor')} -> ${String(suggestion.newValue || 'Sin valor')}`,
        actionUrl: `/governance/suggestions/${suggestion.id}`,
        suggestionId: suggestion.id,
        pushData: { type: notificationType, suggestionId: suggestion.id },
      });

      this.logger.debug(
        `Notified ${recipientIds.length} eligible voters for suggestion ${suggestion.id}`,
      );
    } catch (err) {
      this.logger.warn('Error creating governance notifications:', err);
    }
  }

  private async resolveAudienceForSuggestion(suggestion: {
    entityType: string;
    entityId: string;
    proposedBy: string;
  }): Promise<AudienceResolution> {
    const eligibleVoterIds = await this.resolveOwnershipAudience(
      suggestion.entityType,
      suggestion.entityId,
    );
    eligibleVoterIds.delete(suggestion.proposedBy);

    const publisherReviewerId = await this.resolvePublisherReviewerActorId(
      suggestion.entityType,
      suggestion.entityId,
    );

    return {
      eligibleVoterIds,
      publisherReviewerId,
    };
  }

  private async getGovernanceConfig(): Promise<{
    voteThresholdPercentage: number;
    voteRejectionThresholdPercentage: number;
    voteMinimumRequired: number;
    suggestionExpiryMinutes: number;
    systemReviewExpiryMinutes: number;
    expertReviewExpiryMinutes: number;
  }> {
    const now = Date.now();
    if (this.governanceConfigCache && now - this.governanceConfigCacheAt < GOVERNANCE_CONFIG_TTL_MS) {
      return this.governanceConfigCache;
    }

    const fallback = {
      voteThresholdPercentage: DEFAULT_VOTE_THRESHOLD_PERCENTAGE,
      voteRejectionThresholdPercentage: DEFAULT_VOTE_REJECTION_THRESHOLD_PERCENTAGE,
      voteMinimumRequired: DEFAULT_VOTE_MINIMUM_REQUIRED,
      suggestionExpiryMinutes: DEFAULT_SUGGESTION_EXPIRY_MINUTES,
      systemReviewExpiryMinutes: DEFAULT_SYSTEM_REVIEW_EXPIRY_MINUTES,
      expertReviewExpiryMinutes: DEFAULT_EXPERT_REVIEW_EXPIRY_MINUTES,
    };

    const fetchValue = async (key: string): Promise<string | null> => {
      if (!SYSTEM_API_KEY) return null;
      const response = await fetch(
        `${AUTOMATICS_ADMIN_URL}/api/administration/system-settings/${encodeURIComponent(key)}`,
        {
          headers: {
            'x-system-key': SYSTEM_API_KEY,
          },
          // Render cold-start safe (~60s wake) for inter-service call.
          signal: AbortSignal.timeout(90_000),
        },
      );

      if (!response.ok) return null;
      const payload = (await response.json()) as { value?: string };
      return typeof payload?.value === 'string' ? payload.value : null;
    };

    try {
      const [
        thresholdRaw,
        rejectionThresholdRaw,
        minimumRaw,
        expiryMinutesRaw,
        expiryDaysRaw,
        systemReviewExpiryMinutesRaw,
        expertReviewExpiryMinutesRaw,
      ] = await Promise.all([
        fetchValue('governance.vote.approval_threshold'),
        fetchValue('governance.vote.rejection_threshold'),
        fetchValue('governance.vote.min_participants'),
        fetchValue('governance.vote.expiry_minutes'),
        fetchValue('governance.vote.expiry_days'),
        fetchValue('governance.review.system_expiry_minutes'),
        fetchValue('governance.review.expert_expiry_minutes'),
      ]);

      const voteThresholdPercentage = Number(thresholdRaw ?? fallback.voteThresholdPercentage);
      const voteRejectionThresholdPercentage = Number(
        rejectionThresholdRaw ?? fallback.voteRejectionThresholdPercentage,
      );
      const voteMinimumRequired = Number(minimumRaw ?? fallback.voteMinimumRequired);
      const suggestionExpiryMinutes = Number(
        expiryMinutesRaw
        ?? (
          Number.isFinite(Number(expiryDaysRaw)) && Number(expiryDaysRaw) > 0
            ? Number(expiryDaysRaw) * 24 * 60
            : fallback.suggestionExpiryMinutes
        ),
      );
      const systemReviewExpiryMinutes = Number(
        systemReviewExpiryMinutesRaw ?? fallback.systemReviewExpiryMinutes,
      );
      const expertReviewExpiryMinutes = Number(
        expertReviewExpiryMinutesRaw ?? fallback.expertReviewExpiryMinutes,
      );

      this.governanceConfigCache = {
        voteThresholdPercentage:
          Number.isFinite(voteThresholdPercentage) && voteThresholdPercentage > 0
            ? voteThresholdPercentage
            : fallback.voteThresholdPercentage,
        voteRejectionThresholdPercentage:
          Number.isFinite(voteRejectionThresholdPercentage) && voteRejectionThresholdPercentage > 0
            ? voteRejectionThresholdPercentage
            : fallback.voteRejectionThresholdPercentage,
        voteMinimumRequired:
          Number.isFinite(voteMinimumRequired) && voteMinimumRequired > 0
            ? Math.floor(voteMinimumRequired)
            : fallback.voteMinimumRequired,
        suggestionExpiryMinutes:
          Number.isFinite(suggestionExpiryMinutes) && suggestionExpiryMinutes > 0
            ? Math.floor(suggestionExpiryMinutes)
            : fallback.suggestionExpiryMinutes,
        systemReviewExpiryMinutes:
          Number.isFinite(systemReviewExpiryMinutes) && systemReviewExpiryMinutes > 0
            ? Math.floor(systemReviewExpiryMinutes)
            : fallback.systemReviewExpiryMinutes,
        expertReviewExpiryMinutes:
          Number.isFinite(expertReviewExpiryMinutes) && expertReviewExpiryMinutes > 0
            ? Math.floor(expertReviewExpiryMinutes)
            : fallback.expertReviewExpiryMinutes,
      };
      this.governanceConfigCacheAt = now;
      return this.governanceConfigCache;
    } catch {
      this.logger.warn('Failed to load governance settings from automatics admin API');
      this.governanceConfigCache = fallback;
      this.governanceConfigCacheAt = now;
      return fallback;
    }
  }

  private async dispatchNotificationEvent(input: {
    recipientIds: string[];
    type: NotificationType;
    title: string;
    body?: string;
    actionUrl?: string;
    suggestionId: string;
    pushData?: Record<string, unknown>;
  }): Promise<void> {
    const recipients = Array.from(new Set((input.recipientIds || []).filter(Boolean)));
    if (!recipients.length) return;

    // Fire-and-forget: notifications are non-blocking informational side-effects.
    // Render free-tier cold starts (~60s) must not block governance write flows.
    void dispatchSystemNotification(
      {
        recipientIds: recipients,
        type: input.type,
        title: input.title,
        body: input.body,
        actionUrl: input.actionUrl,
        suggestionId: input.suggestionId,
        sendPush: true,
        pushData: input.pushData,
      },
      {
        logger: {
          warn: (message: string) => this.logger.warn(`[governance:notifications] ${message}`),
        },
      },
    ).catch((err) =>
      this.logger.warn(`[governance:notifications] dispatch failed: ${err instanceof Error ? err.message : String(err)}`),
    );
  }

  private dispatchNotificationEventsInBackground(events: Array<{
    recipientIds: string[];
    type: NotificationType;
    title: string;
    body?: string;
    actionUrl?: string;
    suggestionId: string;
    pushData?: Record<string, unknown>;
  }>): void {
    if (!events.length) return;

    void Promise.allSettled(events.map((event) => this.dispatchNotificationEvent(event))).then((results) => {
      const failures = results.filter((result) => result.status === 'rejected').length;
      if (failures > 0) {
        this.logger.warn(`[governance:notifications] ${failures}/${events.length} notification dispatch task(s) failed in background`);
      }
    });
  }

  private buildLifecycleEntityReference(sample: {
    entityType: string;
    entityName?: string;
  }): string {
    const rawName = String(sample.entityName || '').trim() || sample.entityType;
    const quotedName = `"${rawName}"`;

    if (sample.entityType === GovernanceEntityType.ITEM) {
      return `el item ${quotedName}`;
    }

    if (sample.entityType === GovernanceEntityType.ITEM_VERSION) {
      return `la version ${quotedName}`;
    }

    return `la coleccion ${quotedName}`;
  }

  private getLifecycleEntityTypeLabel(entityType: string): string {
    if (entityType === GovernanceEntityType.ITEM) return 'item';
    if (entityType === GovernanceEntityType.ITEM_VERSION) return 'version';
    return 'coleccion';
  }

  private buildLifecycleSubjectWithField(sample: {
    entityType: string;
    entityName?: string;
    fieldName: string;
    oldValue?: unknown;
    newValue?: unknown;
  }): string {
    const fieldLabel = this.humanizeFieldName(sample.fieldName);
    const entityRef = this.buildLifecycleEntityReference(sample);
    const isCreation = this.isNoneLike(sample.oldValue) && !this.isNoneLike(sample.newValue);

    if (isCreation) {
      return `la creacion en ${fieldLabel} de ${entityRef}`;
    }

    return `el cambio en ${fieldLabel} de ${entityRef}`;
  }

  private dispatchLifecycleDigestNotificationInBackground(
    suggestions: Array<{
      id: string;
      proposedBy: string;
      entityId: string;
      entityType: string;
      fieldName: string;
      oldValue?: unknown;
      newValue?: unknown;
      entityName?: string;
    }>,
    type: NotificationType,
    titleBuilder: (count: number, sample: {
      id: string;
      proposedBy: string;
      entityId: string;
      entityType: string;
      fieldName: string;
      oldValue?: unknown;
      newValue?: unknown;
      entityName?: string;
    }) => string,
    bodyBuilder: (count: number, sample: {
      id: string;
      proposedBy: string;
      entityId: string;
      entityType: string;
      fieldName: string;
      oldValue?: unknown;
      newValue?: unknown;
      entityName?: string;
    }) => string,
    pushType: string,
  ): void {
    if (!suggestions.length) return;

    const byRecipient = new Map<string, Array<{
      id: string;
      proposedBy: string;
      entityId: string;
      entityType: string;
      fieldName: string;
      oldValue?: unknown;
      newValue?: unknown;
      entityName?: string;
    }>>();
    for (const suggestion of suggestions) {
      const key = String(suggestion.proposedBy || '').trim();
      if (!key) continue;
      const group = byRecipient.get(key);
      if (group) group.push(suggestion);
      else byRecipient.set(key, [suggestion]);
    }

    void (async () => {
      const events = await Promise.all(
        Array.from(byRecipient.entries()).map(async ([recipientId, group]) => {
          const sample = group[0];
          let entityName = String(sample.entityName || '').trim();

          if (!entityName) {
            try {
              const display = await this.resolveSuggestionDisplay(sample as any);
              entityName = String(display?.entityName || '').trim();
            } catch {
              entityName = '';
            }
          }

          const sampleWithName = {
            ...sample,
            entityName: entityName || this.getLifecycleEntityTypeLabel(sample.entityType),
          };

          return {
            recipientIds: [recipientId],
            type,
            title: titleBuilder(group.length, sampleWithName),
            body: bodyBuilder(group.length, sampleWithName),
            actionUrl: `/governance/suggestions/${sample.id}`,
            suggestionId: sample.id,
            pushData: {
              type: pushType,
              suggestionId: sample.id,
              suggestionIds: group.map((item) => item.id),
              totalSuggestions: group.length,
            },
          };
        }),
      );

      this.dispatchNotificationEventsInBackground(events);
    })().catch((error) => {
      this.logger.warn(`[governance:notifications] failed to build lifecycle digest notifications: ${String(error)}`);
    });
  }

  private async resolveOwnershipAudience(
    entityType: string,
    entityId: string,
  ): Promise<Set<string>> {
    const recipients = new Set<string>();

    const addUsers = (users: Array<{ UserId: string }>) => {
      for (const user of users) {
        if (user?.UserId) recipients.add(user.UserId);
      }
    };

    if (entityType === GovernanceEntityType.COLLECTION) {
      const owners = await this.prisma.userCollection.findMany({
        where: { CollectionId: entityId },
        select: { UserId: true },
        distinct: ['UserId'],
      });
      addUsers(owners);

      // Creation suggestion: no direct owners yet → use owners of similar collections
      if (recipients.size === 0) {
        const col = await this.prisma.collection.findUnique({
          where: { id: entityId },
          select: { similarityMatches: true },
        });
        const matches = (col?.similarityMatches ?? []) as any[];
        const similarIds = Array.from(
          new Set(
            matches
              .map((m) => m.collectionId || m.id)
              .filter(Boolean),
          ),
        );
        if (similarIds.length > 0) {
          const similarOwners = await this.prisma.userCollection.findMany({
            where: { CollectionId: { in: similarIds } },
            select: { UserId: true },
            distinct: ['UserId'],
          });
          addUsers(similarOwners);
        }
      }
      return recipients;
    }

    if (entityType === GovernanceEntityType.ITEM) {
      const item = await this.prisma.item.findUnique({
        where: { id: entityId },
        select: { collectionId: true, similarityMatches: true },
      });

      const [itemOwners, collectionOwners] = await Promise.all([
        this.prisma.userItem.findMany({
          where: { ItemId: entityId },
          select: { UserId: true },
          distinct: ['UserId'],
        }),
        item?.collectionId
          ? this.prisma.userCollection.findMany({
              where: { CollectionId: item.collectionId },
              select: { UserId: true },
              distinct: ['UserId'],
            })
          : Promise.resolve([]),
      ]);

      addUsers(itemOwners);
      addUsers(collectionOwners);

      // Creation suggestion: no direct owners → use owners of similar items
      if (recipients.size === 0) {
        const matches = (item?.similarityMatches ?? []) as any[];
        const similarIds = Array.from(
          new Set(
            matches
              .map((m) => m.itemId || m.id)
              .filter(Boolean),
          ),
        );
        if (similarIds.length > 0) {
          const similarOwners = await this.prisma.userItem.findMany({
            where: { ItemId: { in: similarIds } },
            select: { UserId: true },
            distinct: ['UserId'],
          });
          addUsers(similarOwners);
        }
      }
      return recipients;
    }

    if (entityType === GovernanceEntityType.ITEM_VERSION) {
      const itemVersion = await this.prisma.itemVersion.findUnique({
        where: { id: entityId },
        select: {
          itemId: true,
          similarityMatches: true,
          item: { select: { collectionId: true } },
        },
      });

      const [versionOwners, itemOwners, collectionOwners] = await Promise.all([
        this.prisma.userItemVersion.findMany({
          where: { ItemVersionId: entityId },
          select: { UserId: true },
          distinct: ['UserId'],
        }),
        itemVersion?.itemId
          ? this.prisma.userItem.findMany({
              where: { ItemId: itemVersion.itemId },
              select: { UserId: true },
              distinct: ['UserId'],
            })
          : Promise.resolve([]),
        itemVersion?.item?.collectionId
          ? this.prisma.userCollection.findMany({
              where: { CollectionId: itemVersion.item.collectionId },
              select: { UserId: true },
              distinct: ['UserId'],
            })
          : Promise.resolve([]),
      ]);

      addUsers(versionOwners);
      addUsers(itemOwners);
      addUsers(collectionOwners);

      // Creation suggestion: no direct owners → use owners of similar versions
      if (recipients.size === 0) {
        const matches = (itemVersion?.similarityMatches ?? []) as any[];
        const similarIds = Array.from(
          new Set(
            matches
              .map((m) => m.versionId || m.itemVersionId || m.id)
              .filter(Boolean),
          ),
        );
        if (similarIds.length > 0) {
          const similarOwners = await this.prisma.userItemVersion.findMany({
            where: { ItemVersionId: { in: similarIds } },
            select: { UserId: true },
            distinct: ['UserId'],
          });
          addUsers(similarOwners);
        }
      }
      return recipients;
    }

    return recipients;
  }

  private async resolvePublisherReviewerActorId(
    entityType: string,
    entityId: string,
  ): Promise<string | null> {
    try {
      if (entityType === GovernanceEntityType.PUBLISHER) {
        const publisher = await this.prisma.publisher.findUnique({
          where: { id: entityId },
          select: { organizationId: true },
        });
        if (!publisher?.organizationId) return null;

        const actor = await this.prisma.actor.findFirst({
          where: { organizationId: publisher.organizationId },
          select: { id: true },
        });
        return actor?.id || null;
      }

      if (entityType === GovernanceEntityType.COLLECTION) {
        const collection = await this.prisma.collection.findUnique({
          where: { id: entityId },
          select: {
            publisher: {
              select: {
                organizationId: true,
              },
            },
          },
        });

        const organizationId = collection?.publisher?.organizationId;
        if (!organizationId) return null;
        const actor = await this.prisma.actor.findFirst({
          where: { organizationId },
          select: { id: true },
        });
        return actor?.id || null;
      }

      if (entityType === GovernanceEntityType.ITEM) {
        const item = await this.prisma.item.findUnique({
          where: { id: entityId },
          select: {
            collection: {
              select: {
                publisher: {
                  select: {
                    organizationId: true,
                  },
                },
              },
            },
          },
        });

        const organizationId = item?.collection?.publisher?.organizationId;
        if (!organizationId) return null;
        const actor = await this.prisma.actor.findFirst({
          where: { organizationId },
          select: { id: true },
        });
        return actor?.id || null;
      }

      if (entityType === GovernanceEntityType.ITEM_VERSION) {
        const itemVersion = await this.prisma.itemVersion.findUnique({
          where: { id: entityId },
          select: {
            item: {
              select: {
                collection: {
                  select: {
                    publisher: {
                      select: {
                        organizationId: true,
                      },
                    },
                  },
                },
              },
            },
          },
        });

        const organizationId = itemVersion?.item?.collection?.publisher?.organizationId;
        if (!organizationId) return null;
        const actor = await this.prisma.actor.findFirst({
          where: { organizationId },
          select: { id: true },
        });
        return actor?.id || null;
      }

      return null;
    } catch (err) {
      this.logger.warn(
        `Failed to resolve publisher reviewer for ${entityType}:${entityId}`,
        err,
      );
      return null;
    }
  }

  /**
   * Convert Prisma model to response DTO
   */
  private toResponseDto(suggestion: any): GovernanceSuggestionResponseDto {
    return {
      Id: suggestion.id,
      EntityType: suggestion.entityType,
      TableName: suggestion.tableName,
      FieldName: suggestion.fieldName,
      EntityId: suggestion.entityId,
      OldValue: suggestion.oldValue,
      NewValue: suggestion.newValue,
      Payload: suggestion.payload ?? undefined,
      ProposedBy: suggestion.proposedBy,
      CreatedAt: suggestion.createdAt,
      ClosedAt: suggestion.closedAt,
      Status: suggestion.status,
      Votes: {
        Approve: suggestion.votesApprove ?? 0,
        Reject: suggestion.votesReject ?? 0,
        Total: (suggestion.votesApprove ?? 0) + (suggestion.votesReject ?? 0),
      },
      ReasonRejection: suggestion.reasonRejection,
      AppliedAt: suggestion.appliedAt,
    };
  }

  private async resolveSuggestionDisplay(suggestion: any): Promise<{
    entityLabel: string;
    entityName: string;
    entityImageUrl?: string | null;
  }> {
    try {
      switch (suggestion.entityType) {
        case GovernanceEntityType.PUBLISHER: {
          const publisher = await this.prisma.publisher.findUnique({
            where: { id: suggestion.entityId },
            select: {
              name: true,
              legalName: true,
            },
          });

          return {
            entityLabel: 'Publisher',
            entityName: publisher?.name || publisher?.legalName || suggestion.entityId,
          };
        }

        case GovernanceEntityType.COLLECTION_TYPE: {
          const collectionType = await this.prisma.collectionType.findUnique({
            where: { id: suggestion.entityId },
            select: { name: true },
          });

          return {
            entityLabel: 'Tipo de colección',
            entityName: collectionType?.name || suggestion.entityId,
          };
        }

        case GovernanceEntityType.COLLECTION_TAG: {
          const collectionTag = await this.prisma.collectionTag.findUnique({
            where: { id: suggestion.entityId },
            select: {
              name: true,
            },
          });

          return {
            entityLabel: 'Tag',
            entityName: collectionTag?.name || suggestion.entityId,
          };
        }

        case GovernanceEntityType.COLLECTION: {
          const collection = await this.prisma.collection.findUnique({
            where: { id: suggestion.entityId },
            select: {
              name: true,
              imageUrl: true,
              thumbnailUrl: true,
              collectionTag: {
                select: {
                  name: true,
                },
              },
            },
          });

          const collectionBaseName = collection?.name || suggestion.entityId;
          const tagName = String(collection?.collectionTag?.name || '').trim();
          const collectionDisplayName = tagName
            ? `${collectionBaseName} de ${tagName}`
            : collectionBaseName;

          return {
            entityLabel: 'Colección',
            entityName: collectionDisplayName,
            entityImageUrl: collection?.imageUrl || collection?.thumbnailUrl || null,
          };
        }

        case GovernanceEntityType.ITEM: {
          const item = await this.prisma.item.findUnique({
            where: { id: suggestion.entityId },
            select: {
              name: true,
              number: true,
              imageUrl: true,
              collection: {
                select: {
                  name: true,
                },
              },
            },
          });

          const itemBaseName = String(item?.name || suggestion.entityId).trim();
          const itemNumber = String(item?.number || '').trim();
          const collectionName = String(item?.collection?.name || '').trim();
          const numberAndName = itemNumber ? `${itemNumber}-${itemBaseName}` : itemBaseName;
          const itemName = collectionName
            ? `${numberAndName} de ${collectionName}`
            : numberAndName;

          return {
            entityLabel: 'Item',
            entityName: itemName,
            entityImageUrl: item?.imageUrl || null,
          };
        }

        case GovernanceEntityType.ITEM_VERSION: {
          const itemVersion = await this.prisma.itemVersion.findUnique({
            where: { id: suggestion.entityId },
            select: {
              versionName: true,
              versionCode: true,
              imageUrl: true,
              item: {
                select: {
                  imageUrl: true,
                },
              },
            },
          });

          const versionName = itemVersion?.versionName || itemVersion?.versionCode || suggestion.entityId;

          return {
            entityLabel: 'Versión',
            entityName: versionName,
            entityImageUrl: itemVersion?.imageUrl || itemVersion?.item?.imageUrl || null,
          };
        }

        default:
          return {
            entityLabel: suggestion.entityType || 'Entidad',
            entityName: suggestion.entityId,
            entityImageUrl: null,
          };
      }
    } catch (err) {
      this.logger.warn(
        `Failed to resolve display for suggestion ${suggestion.id}`,
        err,
      );

      return {
        entityLabel: suggestion.entityType || 'Entidad',
        entityName: suggestion.entityId,
        entityImageUrl: null,
      };
    }
  }

  private humanizeFieldName(fieldName: string): string {
    const normalized = String(fieldName || '').trim();
    const special: Record<string, string> = {
      imageUrl: 'URL de imagen',
      catalogImages: 'Galería de imágenes',
      thumbnailUrl: 'URL de miniatura',
      totalItems: 'Total de items',
      officialUrl: 'URL oficial',
      logoUrl: 'URL de logo',
      websiteUrl: 'Sitio web',
    };
    if (special[normalized]) return special[normalized];
    const spaced = normalized
      .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
      .replace(/[_-]+/g, ' ')
      .trim();
    if (!spaced) return 'Campo';
    return spaced.charAt(0).toUpperCase() + spaced.slice(1).toLowerCase();
  }

  private parseSuggestionValue(fieldName: string, value: string | null | undefined): any {
    if (value === null || value === undefined) return null;
    const raw = String(value).trim();
    if (!raw) return null;

    if (['totalItems', 'year', 'totalPrintRun', 'votesApprove', 'votesReject'].includes(fieldName)) {
      const n = Number(raw);
      return Number.isFinite(n) ? Math.trunc(n) : null;
    }

    if (['isLimitedEdition', 'verifiedStatus'].includes(fieldName)) {
      return ['1', 'true', 'yes', 'si'].includes(raw.toLowerCase());
    }

    if (['releaseDate', 'discontinuedDate', 'approvedAt'].includes(fieldName)) {
      const d = new Date(raw);
      return Number.isNaN(d.getTime()) ? null : d;
    }

    return raw;
  }

  private async applyApprovedSuggestionChange(suggestion: {
    entityType: string;
    entityId: string;
    fieldName: string;
    newValue?: string | null;
    payload?: Record<string, unknown> | null;
    proposedBy?: string | null;
  }): Promise<void> {
    const fieldName = String(suggestion.fieldName || '').trim();
    if (!fieldName) return;

    // Creation suggestion: flip the wiki entity's suggestionStatus to
    // APPROVED. The entity already exists; governance just unlocks it for
    // public visibility/usage.
    if (fieldName === CREATION_FIELD_NAME) {
      await this.applyWikiCreationDecision(
        suggestion.entityType as GovernanceEntityType,
        suggestion.entityId,
        'APPROVED',
      );
      return;
    }

    if (fieldName === 'catalogImages') {
      // Catalog image galleries (CollectionImage / ItemImage / ItemVersionImage)
      // have been removed in favor of the inventory-driven cover model: the
      // primary inventory image of any user mirrors automatically into the
      // parent template's `imageUrl`. Catalog-image suggestions therefore now
      // only update the single `imageUrl` field on the parent.
      const payload = suggestion.payload && typeof suggestion.payload === 'object'
        ? suggestion.payload as any
        : null;
      const catalogImages = Array.isArray(payload?.catalogImages) ? payload.catalogImages : [];
      const primaryImage = catalogImages.find((image: any) => image?.isPrimary) || catalogImages[0] || null;
      const coverUrl = primaryImage?.url ? String(primaryImage.url).trim() : null;
      const thumbnailUrl = primaryImage?.thumbnailUrl ? String(primaryImage.thumbnailUrl).trim() : null;

      if (suggestion.entityType === GovernanceEntityType.COLLECTION) {
        await this.prisma.collection.update({
          where: { id: suggestion.entityId },
          data: {
            imageUrl: coverUrl,
            thumbnailUrl,
          },
        });
        return;
      }

      if (suggestion.entityType === GovernanceEntityType.ITEM) {
        await this.prisma.item.update({
          where: { id: suggestion.entityId },
          data: { imageUrl: coverUrl },
        });
        return;
      }

      if (suggestion.entityType === GovernanceEntityType.ITEM_VERSION) {
        await this.prisma.itemVersion.update({
          where: { id: suggestion.entityId },
          data: { imageUrl: coverUrl },
        });
        return;
      }
    }

    const value = this.parseSuggestionValue(fieldName, suggestion.newValue);
    const actorId = suggestion.proposedBy || undefined;

    if (suggestion.entityType === GovernanceEntityType.COLLECTION) {
      if (fieldName === 'containerType') {
        await this.callWikiCollectionPatch(
          suggestion.entityId,
          '/patch/container-type',
          { containerType: value },
          actorId,
        );
        return;
      }

      if (fieldName === 'totalItems') {
        if (typeof value !== 'number' || !Number.isFinite(value)) return;
        await this.callWikiCollectionPatch(
          suggestion.entityId,
          '/patch/total-items',
          { totalItems: value },
          actorId,
        );
        return;
      }

      if (fieldName === 'numberingType') {
        await this.callWikiCollectionPatch(
          suggestion.entityId,
          '/patch/numbering-type',
          { numberingType: value },
          actorId,
        );
        return;
      }

      const allowed = new Set([
        'name', 'description', 'year', 'edition', 'series', 'totalItems', 'numberingType', 'containerType',
        'rarity', 'thumbnailUrl', 'imageUrl', 'officialUrl', 'isLimitedEdition', 'totalPrintRun',
      ]);
      if (!allowed.has(fieldName)) return;
      await this.prisma.collection.update({ where: { id: suggestion.entityId }, data: { [fieldName]: value } as any });
      return;
    }

    if (suggestion.entityType === GovernanceEntityType.ITEM) {
      const allowed = new Set([
        'name', 'description', 'number', 'imageUrl', 'rarity', 'subset', 'isChase', 'isPromo', 'isError',
      ]);
      if (!allowed.has(fieldName)) return;
      await this.prisma.item.update({ where: { id: suggestion.entityId }, data: { [fieldName]: value } as any });
      return;
    }

    if (suggestion.entityType === GovernanceEntityType.ITEM_VERSION) {
      const allowed = new Set([
        'versionName', 'versionCode', 'description', 'imageUrl', 'colorVariant', 'finish',
        'serialNumberRange', 'autographDetails', 'gradingService', 'gradeValue', 'estimatedValue',
        'currency', 'numberingType', 'numberingRange', 'rarity',
      ]);
      if (!allowed.has(fieldName)) return;
      await this.prisma.itemVersion.update({ where: { id: suggestion.entityId }, data: { [fieldName]: value } as any });
      return;
    }

    if (suggestion.entityType === GovernanceEntityType.PUBLISHER) {
      const allowed = new Set([
        'name', 'legalName', 'description', 'logoUrl', 'websiteUrl', 'countryCode', 'foundedYear',
      ]);
      if (!allowed.has(fieldName)) return;
      await this.prisma.publisher.update({ where: { id: suggestion.entityId }, data: { [fieldName]: value } as any });
      return;
    }

    if (suggestion.entityType === GovernanceEntityType.COLLECTION_TYPE) {
      const allowed = new Set(['name', 'slug', 'description', 'iconUrl', 'colorCode', 'displayOrder']);
      if (!allowed.has(fieldName)) return;
      await this.prisma.collectionType.update({ where: { id: suggestion.entityId }, data: { [fieldName]: value } as any });
      return;
    }

    if (suggestion.entityType === GovernanceEntityType.COLLECTION_TAG) {
      const allowed = new Set(['name', 'slug', 'description', 'iconUrl', 'colorCode', 'popularityScore']);
      if (!allowed.has(fieldName)) return;
      await this.prisma.collectionTag.update({ where: { id: suggestion.entityId }, data: { [fieldName]: value } as any });
    }
  }

  /**
   * Apply a creation-suggestion outcome to the underlying wiki entity by
   * flipping its `suggestionStatus` (and `approvedAt` on APPROVED). Used
   * both on approval and rejection of creation-type suggestions.
   */
  private async applyWikiCreationDecision(
    entityType: GovernanceEntityType,
    entityId: string,
    decision: 'APPROVED' | 'REJECTED',
  ): Promise<void> {
    const approved = decision === 'APPROVED';
    const baseData: Record<string, unknown> = {
      suggestionStatus: decision,
      ...(approved ? { approvedAt: new Date() } : {}),
    };

    try {
      switch (entityType) {
        case GovernanceEntityType.COLLECTION: {
          // Fetch current status BEFORE flipping so we can cascade only the
          // child Items that were batch-created and inherited the parent's
          // pre-decision status. Items that were promoted/rejected through
          // their own governance flow are left untouched.
          const current = await this.prisma.collection.findUnique({
            where: { id: entityId },
            select: { suggestionStatus: true },
          });
          await this.prisma.collection.update({ where: { id: entityId }, data: baseData as any });

          if (current?.suggestionStatus && current.suggestionStatus !== decision) {
            try {
              const cascade = await this.prisma.item.updateMany({
                where: {
                  collectionId: entityId,
                  suggestionStatus: current.suggestionStatus,
                },
                data: baseData as any,
              });
              if (cascade.count > 0) {
                this.logger.log(
                  `[applyWikiCreationDecision] Cascade ${decision} to ${cascade.count} child item(s) of Collection ${entityId}`,
                );
              }
            } catch (cascadeErr) {
              this.logger.warn(
                `[applyWikiCreationDecision] Item cascade failed for Collection ${entityId}: ${cascadeErr instanceof Error ? cascadeErr.message : String(cascadeErr)}`,
              );
            }
          }
          return;
        }
        case GovernanceEntityType.ITEM:
          await this.prisma.item.update({ where: { id: entityId }, data: baseData as any });
          return;
        case GovernanceEntityType.ITEM_VERSION:
          await this.prisma.itemVersion.update({ where: { id: entityId }, data: baseData as any });
          return;
        case GovernanceEntityType.PUBLISHER:
          await this.prisma.publisher.update({ where: { id: entityId }, data: baseData as any });
          return;
        case GovernanceEntityType.COLLECTION_TYPE:
          await this.prisma.collectionType.update({ where: { id: entityId }, data: baseData as any });
          return;
        case GovernanceEntityType.COLLECTION_TAG:
          await this.prisma.collectionTag.update({ where: { id: entityId }, data: baseData as any });
          return;
      }
    } catch (err) {
      this.logger.warn(
        `[applyWikiCreationDecision] Failed to flip ${entityType}:${entityId} to ${decision}: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async callWikiCollectionPatch(
    collectionId: string,
    subPath: string,
    payload: Record<string, unknown>,
    actorId?: string,
  ): Promise<void> {
    const rawPath = `/wiki/collections/${encodeURIComponent(collectionId)}${subPath}`;
    const apiPath = `/api${rawPath}`;
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (actorId) headers['x-actor-id'] = actorId;
    if (SYSTEM_API_KEY) headers['x-system-key'] = SYSTEM_API_KEY;

    const candidateBases = new Set<string>();
    const configuredBase = String(WIKI_API_URL || '').trim().replace(/\/$/, '');
    if (configuredBase) {
      candidateBases.add(configuredBase);
      try {
        const parsed = new URL(configuredBase);
        if (parsed.hostname === 'localhost') {
          const ipv4 = `${parsed.protocol}//127.0.0.1${parsed.port ? `:${parsed.port}` : ''}`;
          candidateBases.add(ipv4);
        }
      } catch {
        // Ignore URL parse errors and rely on configured base only.
      }
    }

    if (candidateBases.size === 0) {
      candidateBases.add('http://localhost:3004');
      candidateBases.add('http://127.0.0.1:3004');
    }

    let lastFailure = 'unknown error';
    for (const base of candidateBases) {
      for (const path of [apiPath, rawPath]) {
        const url = `${base}${path}`;
        try {
          const response = await fetch(url, {
            method: 'PATCH',
            headers,
            body: JSON.stringify(payload),
            // Render cold-start safe (~60s wake) for inter-service call.
            signal: AbortSignal.timeout(90_000),
          });

          if (response.ok) return;

          const details = await response.text().catch(() => '');
          lastFailure = `${url} -> ${response.status}${details ? ` ${details}` : ''}`;
        } catch (error) {
          lastFailure = `${url} -> ${(error as Error)?.message || 'fetch failed'}`;
        }
      }
    }

    throw new BadRequestException(
      `Failed to materialize collection patch (${subPath}): ${lastFailure}`,
    );
  }
}
