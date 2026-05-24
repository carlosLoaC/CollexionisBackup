import { NotificationType } from '@collexionis/lib/enums';
import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import { fireAndForget } from '@collexionis/lib/utils';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import type { Wishlist, WishlistTargetType } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

const NOTIFICATIONS_INTERNAL_URL = process.env.NOTIFICATIONS_API_URL || 'http://localhost:3010';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';
const BILLING_INTERNAL_URL = process.env.BILLING_INTERNAL_URL || 'http://localhost:3013';

export interface AddToWishlistDto {
  actorId: string;
  itemId?: string;
  targetId?: string;
  targetType?: string;
  notes?: string;
}

export interface UpdateWishlistTrackerDto {
  trackerEnabled?: boolean;
  trackerMaxPurchaseAmount?: number | null;
  trackerMaxBidAmount?: number | null;
  trackerMaxOfferItems?: number | null;
  trackerInventoryScope?: 'COPIES' | 'SHOWCASE' | 'COPIES_AND_SHOWCASE';
  trackerGeoScope?: 'SAME_CITY' | 'ANYWHERE';
  trackerAllowAutoPurchase?: boolean;
  trackerAllowAutoBid?: boolean;
  trackerAllowAutoTrade?: boolean;
}

export interface ProcessMarketTrackerInput {
  assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
  assetRecordId: string;
  ownerActorId: string;
  marketStatus: 'ForSale' | 'ForTrade' | 'ForAuction';
  targetType: 'collection' | 'item' | 'itemVersion';
  targetId: string;
  price?: number;
  currency?: string;
  city?: string;
}

type WishlistConsumptionAction = 'advisor' | 'agent';

type BillingConsumptionResponse = {
  status?: string;
  ledgerId?: string;
};

type BillingRefundResponse = {
  status?: string;
};

type BillingPlanInfoResponse = {
  subscriptionPlan?: string;
};

type WishlistEconomyLogEvent =
  | 'toggle_attempt'
  | 'toggle_success'
  | 'refund_success'
  | 'toggle_error'
  | 'refund_error';

type WishlistEconomyLogPayload = {
  actorId: string;
  actorPlan: string;
  action: WishlistConsumptionAction;
  event: WishlistEconomyLogEvent;
  wishlistId?: string;
  ledgerId?: string;
  httpStatus?: number;
  errorCode?: string;
};

type WishlistEconomyRuntimeCounters = {
  AdvisorToggleAttempt: number;
  AdvisorToggleSuccess: number;
  AdvisorRefundSuccess: number;
  AdvisorError: number;
  AgentToggleAttempt: number;
  AgentToggleSuccess: number;
  AgentRefundSuccess: number;
  AgentError: number;
};

@Injectable()
export class WishlistService {
  private readonly logger = new Logger(WishlistService.name);
  private readonly actorPlanCache = new Map<string, { plan: string; fetchedAtMs: number }>();
  private readonly actorPlanCacheTtlMs = 5 * 60_000;
  private readonly runtimeCounters: WishlistEconomyRuntimeCounters = {
    AdvisorToggleAttempt: 0,
    AdvisorToggleSuccess: 0,
    AdvisorRefundSuccess: 0,
    AdvisorError: 0,
    AgentToggleAttempt: 0,
    AgentToggleSuccess: 0,
    AgentRefundSuccess: 0,
    AgentError: 0,
  };

  constructor(private readonly prisma: PrismaService) {}

  getRuntimeCounters(): WishlistEconomyRuntimeCounters {
    return { ...this.runtimeCounters };
  }

  private incrementCounter(counter: keyof WishlistEconomyRuntimeCounters): void {
    this.runtimeCounters[counter] += 1;
  }

  private async resolveActorPlanForLog(actorId: string): Promise<string> {
    const now = Date.now();
    const cached = this.actorPlanCache.get(actorId);
    if (cached && now - cached.fetchedAtMs < this.actorPlanCacheTtlMs) {
      return cached.plan;
    }

    try {
      const res = await fetch(`${BILLING_INTERNAL_URL}/billing/subscription/plan/${actorId}`, {
        headers: {
          'x-system-api-key': SYSTEM_API_KEY,
        },
      });
      if (!res.ok) {
        return cached?.plan ?? 'UNKNOWN';
      }
      const body = (await res.json().catch(() => ({}))) as BillingPlanInfoResponse;
      const plan = String(body.subscriptionPlan || '').trim() || 'UNKNOWN';
      this.actorPlanCache.set(actorId, { plan, fetchedAtMs: now });
      return plan;
    } catch {
      return cached?.plan ?? 'UNKNOWN';
    }
  }

  private async emitWishlistEconomyLog(
    payload: Omit<WishlistEconomyLogPayload, 'actorPlan'>,
  ): Promise<void> {
    const actorPlan = await this.resolveActorPlanForLog(payload.actorId);
    this.logger.log(
      `[wishlist:economy] ${JSON.stringify({ ...payload, actorPlan, at: new Date().toISOString() })}`,
    );
  }

  private getConsumptionReason(
    action: WishlistConsumptionAction,
  ): 'CONSUMPTION_ADVISOR_MATCH' | 'CONSUMPTION_AGENT_MATCH' {
    return action === 'agent' ? 'CONSUMPTION_AGENT_MATCH' : 'CONSUMPTION_ADVISOR_MATCH';
  }

  private buildConsumptionOperation(action: WishlistConsumptionAction, wishlistId: string): string {
    return `wishlist.${action}.toggle.${wishlistId}`;
  }

  private async callBillingConsumption(input: {
    actorId: string;
    wishlistId: string;
    action: WishlistConsumptionAction;
  }): Promise<string> {
    const payload = {
      authUserId: input.actorId,
      operation: this.buildConsumptionOperation(input.action, input.wishlistId),
      reason: this.getConsumptionReason(input.action),
      rarityScore: 1_000_000,
      supplyRatio: 1,
      visibilityRatio: 1,
      actionType: input.action,
      metadata: {
        source: 'trading.wishlist.toggle',
        wishlistId: input.wishlistId,
        action: input.action,
      },
    };

    const res = await fetch(`${BILLING_INTERNAL_URL}/economy/consumption`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-system-api-key': SYSTEM_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => 'unknown_error');
      this.logger.warn(
        `billing consumption failed status=${res.status} action=${input.action} actorId=${input.actorId} wishlistId=${input.wishlistId} body=${errorText}`,
      );
      await this.emitWishlistEconomyLog({
        actorId: input.actorId,
        action: input.action,
        event: 'toggle_error',
        wishlistId: input.wishlistId,
        httpStatus: res.status,
        errorCode: 'BILLING_CONSUMPTION_FAILED',
      });
      throw new BadRequestException('Could not charge tokens for wishlist activation');
    }

    const body = (await res.json().catch(() => ({}))) as BillingConsumptionResponse;
    const ledgerId = String(body.ledgerId || '').trim();
    if (!ledgerId) {
      throw new InternalServerErrorException('Billing consumption did not return ledgerId');
    }
    if (input.action === 'advisor') {
      this.incrementCounter('AdvisorToggleSuccess');
    } else {
      this.incrementCounter('AgentToggleSuccess');
    }
    await this.emitWishlistEconomyLog({
      actorId: input.actorId,
      action: input.action,
      event: 'toggle_success',
      wishlistId: input.wishlistId,
      ledgerId,
    });
    return ledgerId;
  }

  private async callBillingRefund(input: {
    actorId: string;
    originalLedgerId: string;
    action: WishlistConsumptionAction;
  }): Promise<void> {
    const payload = {
      authUserId: input.actorId,
      originalLedgerId: input.originalLedgerId,
      refundReason: `wishlist_${input.action}_deactivated`,
      metadata: {
        source: 'trading.wishlist.toggle',
        action: input.action,
      },
    };

    const res = await fetch(`${BILLING_INTERNAL_URL}/economy/refund`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-system-api-key': SYSTEM_API_KEY,
      },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const errorText = await res.text().catch(() => 'unknown_error');
      this.logger.warn(
        `billing refund failed status=${res.status} action=${input.action} actorId=${input.actorId} ledger=${input.originalLedgerId} body=${errorText}`,
      );
      await this.emitWishlistEconomyLog({
        actorId: input.actorId,
        action: input.action,
        event: 'refund_error',
        ledgerId: input.originalLedgerId,
        httpStatus: res.status,
        errorCode: 'BILLING_REFUND_FAILED',
      });
      throw new BadRequestException('Could not refund tokens for wishlist deactivation');
    }

    await res.json().catch(() => ({} as BillingRefundResponse));
    if (input.action === 'advisor') {
      this.incrementCounter('AdvisorRefundSuccess');
    } else {
      this.incrementCounter('AgentRefundSuccess');
    }
    await this.emitWishlistEconomyLog({
      actorId: input.actorId,
      action: input.action,
      event: 'refund_success',
      ledgerId: input.originalLedgerId,
    });
  }

  private normalizeTargetType(targetType?: string): WishlistTargetType {
    const normalized = String(targetType || 'item').trim().toLowerCase();

    if (normalized === 'collection') return 'COLLECTION';
    if (normalized === 'item') return 'ITEM';
    if (normalized === 'itemversion' || normalized === 'item_version' || normalized === 'item-version') {
      return 'ITEM_VERSION';
    }

    throw new BadRequestException('Invalid wishlist targetType. Use collection, item or itemVersion');
  }

  private resolveTargetId(dto: AddToWishlistDto): string {
    const targetId = String(dto.targetId || dto.itemId || '').trim();
    if (!targetId) {
      throw new BadRequestException('targetId is required');
    }
    return targetId;
  }

  async getQuota(actorId: string) {
    const actor = await this.prisma.actor.findUnique({
      where: { id: actorId },
      select: { id: true, wishlistSlotsLimit: true, wishlistSlotsUsed: true },
    });

    if (!actor) {
      throw new NotFoundException('Actor not found');
    }

    return {
      actorId: actor.id,
      limit: actor.wishlistSlotsLimit,
      used: actor.wishlistSlotsUsed,
      remaining:
        actor.wishlistSlotsLimit == null
          ? null
          : Math.max(actor.wishlistSlotsLimit - actor.wishlistSlotsUsed, 0),
      unlimited: actor.wishlistSlotsLimit == null,
    };
  }

  /**
   * Agregar a wishlist
   */
  async addToWishlist(dto: AddToWishlistDto): Promise<Wishlist> {
    const targetId = this.resolveTargetId(dto);
    const targetType = this.normalizeTargetType(dto.targetType);

    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.actor.findUnique({
        where: { id: dto.actorId },
        select: { id: true, wishlistSlotsLimit: true, wishlistSlotsUsed: true },
      });

      if (!actor) {
        throw new NotFoundException('Actor not found');
      }

      if (actor.wishlistSlotsLimit != null && actor.wishlistSlotsUsed >= actor.wishlistSlotsLimit) {
        throw new ForbiddenException('Wishlist quota exceeded for this actor');
      }

      const existing = await tx.wishlist.findFirst({
        where: {
          ActorId: dto.actorId,
          TargetType: targetType,
          TargetId: targetId,
        },
      });

      if (existing) {
        throw new ConflictException('Target already in wishlist');
      }

      const created = await tx.wishlist.create({
        data: {
          ActorId: dto.actorId,
          TargetType: targetType,
          TargetId: targetId,
          Notes: dto.notes,
        },
      });

      await tx.actor.update({
        where: { id: dto.actorId },
        data: { wishlistSlotsUsed: actor.wishlistSlotsUsed + 1 },
      });

      return created;
    });
  }

  /**
   * Obtener mi wishlist
   */
  async getMyWishlist(actorId: string) {
    return this.prisma.wishlist.findMany({
      where: { ActorId: actorId },
      orderBy: { AddedAt: 'desc' },
    });
  }

  async updateTrackerConfig(id: string, actorId: string, dto: UpdateWishlistTrackerDto): Promise<Wishlist> {
    const entry = await this.prisma.wishlist.findUnique({ where: { Id: id } });
    if (!entry) {
      throw new NotFoundException('Wishlist entry not found');
    }
    if (entry.ActorId !== actorId) {
      throw new ForbiddenException('Unauthorized');
    }

    const currentAgentEnabled = Boolean(
      entry.TrackerAllowAutoBid || entry.TrackerAllowAutoPurchase || entry.TrackerAllowAutoTrade,
    );
    const nextTrackerEnabled = dto.trackerEnabled ?? entry.TrackerEnabled;
    const nextAgentEnabled =
      dto.trackerAllowAutoBid !== undefined
        ? dto.trackerAllowAutoBid
        : dto.trackerAllowAutoPurchase !== undefined
          ? dto.trackerAllowAutoPurchase
          : dto.trackerAllowAutoTrade !== undefined
            ? dto.trackerAllowAutoTrade
            : currentAgentEnabled;

    let advisorLedgerIdPatch: string | null | undefined;
    if (!entry.TrackerEnabled && nextTrackerEnabled) {
      this.incrementCounter('AdvisorToggleAttempt');
      await this.emitWishlistEconomyLog({
        actorId,
        action: 'advisor',
        event: 'toggle_attempt',
        wishlistId: id,
      });
      try {
        advisorLedgerIdPatch = await this.callBillingConsumption({
          actorId,
          wishlistId: id,
          action: 'advisor',
        });
      } catch (error) {
        this.incrementCounter('AdvisorError');
        throw error;
      }
    } else if (entry.TrackerEnabled && !nextTrackerEnabled && entry.AdvisorConsumptionLedgerId) {
      try {
        await this.callBillingRefund({
          actorId,
          originalLedgerId: entry.AdvisorConsumptionLedgerId,
          action: 'advisor',
        });
      } catch (error) {
        this.incrementCounter('AdvisorError');
        throw error;
      }
      advisorLedgerIdPatch = null;
    }

    let agentLedgerIdPatch: string | null | undefined;
    if (!currentAgentEnabled && nextAgentEnabled) {
      this.incrementCounter('AgentToggleAttempt');
      await this.emitWishlistEconomyLog({
        actorId,
        action: 'agent',
        event: 'toggle_attempt',
        wishlistId: id,
      });
      try {
        agentLedgerIdPatch = await this.callBillingConsumption({
          actorId,
          wishlistId: id,
          action: 'agent',
        });
      } catch (error) {
        this.incrementCounter('AgentError');
        throw error;
      }
    } else if (currentAgentEnabled && !nextAgentEnabled && entry.AgentConsumptionLedgerId) {
      try {
        await this.callBillingRefund({
          actorId,
          originalLedgerId: entry.AgentConsumptionLedgerId,
          action: 'agent',
        });
      } catch (error) {
        this.incrementCounter('AgentError');
        throw error;
      }
      agentLedgerIdPatch = null;
    }

    return this.prisma.wishlist.update({
      where: { Id: id },
      data: {
        ...(advisorLedgerIdPatch !== undefined
          ? { AdvisorConsumptionLedgerId: advisorLedgerIdPatch }
          : {}),
        ...(agentLedgerIdPatch !== undefined
          ? { AgentConsumptionLedgerId: agentLedgerIdPatch }
          : {}),
        ...(dto.trackerEnabled !== undefined ? { TrackerEnabled: dto.trackerEnabled } : {}),
        ...(dto.trackerMaxPurchaseAmount !== undefined
          ? { TrackerMaxPurchaseAmount: dto.trackerMaxPurchaseAmount }
          : {}),
        ...(dto.trackerMaxBidAmount !== undefined ? { TrackerMaxBidAmount: dto.trackerMaxBidAmount } : {}),
        ...(dto.trackerMaxOfferItems !== undefined ? { TrackerMaxOfferItems: dto.trackerMaxOfferItems } : {}),
        ...(dto.trackerInventoryScope ? { TrackerInventoryScope: dto.trackerInventoryScope } : {}),
        ...(dto.trackerGeoScope ? { TrackerGeoScope: dto.trackerGeoScope } : {}),
        ...(dto.trackerAllowAutoPurchase !== undefined
          ? { TrackerAllowAutoPurchase: dto.trackerAllowAutoPurchase }
          : {}),
        ...(dto.trackerAllowAutoBid !== undefined ? { TrackerAllowAutoBid: dto.trackerAllowAutoBid } : {}),
        ...(dto.trackerAllowAutoTrade !== undefined ? { TrackerAllowAutoTrade: dto.trackerAllowAutoTrade } : {}),
      },
    });
  }

  async processMarketActivation(input: ProcessMarketTrackerInput) {
    const normalizedTargetType = this.normalizeTargetType(input.targetType);
    const trackers = await this.prisma.wishlist.findMany({
      where: {
        TrackerEnabled: true,
        TargetType: normalizedTargetType,
        TargetId: input.targetId,
        ActorId: { not: input.ownerActorId },
      },
      include: {
        actor: {
          include: {
            profile: true,
          },
        },
      },
      take: 500,
    });

    const executed: Array<{ wishlistId: string; actorId: string; action: string; offerId?: string }> = [];

    for (const tracker of trackers) {
      if (tracker.TrackerGeoScope === 'SAME_CITY' && input.city) {
        const actorCity = tracker.actor?.profile?.city || '';
        if (actorCity && actorCity.toLowerCase() !== input.city.toLowerCase()) {
          continue;
        }
      }

      if (input.marketStatus === 'ForSale' && tracker.TrackerAllowAutoPurchase) {
        const maxPurchase = Number(tracker.TrackerMaxPurchaseAmount || 0);
        const price = Number(input.price || 0);
        if (price > 0 && maxPurchase > 0 && price <= maxPurchase) {
          const existing = await this.prisma.tradingOffer.findFirst({
            where: {
              FromUserId: tracker.ActorId,
              ToUserId: input.ownerActorId,
              OfferType: 'PURCHASE',
              OR: [
                input.assetType === 'USER_COLLECTION' ? { UserCollectionId: input.assetRecordId } : {},
                input.assetType === 'USER_ITEM' ? { UserItemId: input.assetRecordId } : {},
                input.assetType === 'USER_ITEM_VERSION' ? { UserItemVersionId: input.assetRecordId } : {},
              ],
              Status: { in: ['PENDING', 'ACCEPTED'] },
            },
            select: { Id: true },
          });

          if (existing) {
            executed.push({ wishlistId: tracker.Id, actorId: tracker.ActorId, action: 'SKIPPED_DUPLICATE', offerId: existing.Id });
            continue;
          }

          const created = await this.prisma.tradingOffer.create({
            data: {
              FromUserId: tracker.ActorId,
              ToUserId: input.ownerActorId,
              OfferType: 'PURCHASE',
              OfferedAmount: price,
              Currency: (input.currency || 'USD').toUpperCase(),
              Message: 'Oferta automática del rastreador',
              OfferedUserItemIds: [],
              ...(input.assetType === 'USER_COLLECTION' ? { UserCollectionId: input.assetRecordId } : {}),
              ...(input.assetType === 'USER_ITEM' ? { UserItemId: input.assetRecordId } : {}),
              ...(input.assetType === 'USER_ITEM_VERSION' ? { UserItemVersionId: input.assetRecordId } : {}),
            },
            select: { Id: true },
          });

          await this.prisma.wishlist.update({
            where: { Id: tracker.Id },
            data: { TrackerLastRunAt: new Date() },
          });

          await this.dispatchTrackerNotification({
            recipientIds: [tracker.ActorId],
            title: 'Rastreador ejecutó compra automática',
            body: `Se creó una oferta automática para el objetivo ${tracker.TargetId}.`,
            event: 'AUTO_PURCHASE',
            targetId: tracker.TargetId,
            offerId: created.Id,
          });

          executed.push({ wishlistId: tracker.Id, actorId: tracker.ActorId, action: 'AUTO_PURCHASE', offerId: created.Id });
          continue;
        }
      }

      await this.prisma.wishlist.update({
        where: { Id: tracker.Id },
        data: { TrackerLastRunAt: new Date() },
      });

      await this.dispatchTrackerNotification({
        recipientIds: [tracker.ActorId],
        title: 'Rastreador encontró una coincidencia',
        body: `El objetivo ${tracker.TargetId} entró en mercado (${input.marketStatus}).`,
        event: 'MATCH_FOUND',
        targetId: tracker.TargetId,
      });

      executed.push({ wishlistId: tracker.Id, actorId: tracker.ActorId, action: 'MATCH_NOTIFIED' });
    }

    return {
      processed: trackers.length,
      executed,
    };
  }

  /**
   * Remover de wishlist
   */
  async removeFromWishlist(id: string, actorId: string): Promise<void> {
    const entry = await this.prisma.wishlist.findUnique({ where: { Id: id } });
    if (!entry) {
      throw new NotFoundException('Wishlist entry not found');
    }
    if (entry.ActorId !== actorId) {
      throw new ForbiddenException('Unauthorized');
    }

    if (entry.AdvisorConsumptionLedgerId) {
      try {
        await this.callBillingRefund({
          actorId,
          originalLedgerId: entry.AdvisorConsumptionLedgerId,
          action: 'advisor',
        });
      } catch (error) {
        this.incrementCounter('AdvisorError');
        throw error;
      }
    }
    if (entry.AgentConsumptionLedgerId) {
      try {
        await this.callBillingRefund({
          actorId,
          originalLedgerId: entry.AgentConsumptionLedgerId,
          action: 'agent',
        });
      } catch (error) {
        this.incrementCounter('AgentError');
        throw error;
      }
    }

    await this.prisma.$transaction(async (tx) => {
      const item = await tx.wishlist.findUnique({
        where: { Id: id },
      });

      if (!item) {
        throw new NotFoundException('Wishlist entry not found');
      }

      if (item.ActorId !== actorId) {
        throw new ForbiddenException('Unauthorized');
      }

      const actor = await tx.actor.findUnique({
        where: { id: actorId },
        select: { wishlistSlotsUsed: true },
      });

      await tx.wishlist.delete({
        where: { Id: id },
      });

      if (actor) {
        await tx.actor.update({
          where: { id: actorId },
          data: { wishlistSlotsUsed: Math.max(actor.wishlistSlotsUsed - 1, 0) },
        });
      }
    });
  }

  /**
   * Actualizar notas
   */
  async updateNotes(id: string, actorId: string, notes: string): Promise<Wishlist> {
    const item = await this.prisma.wishlist.findUnique({
      where: { Id: id },
    });

    if (!item) {
      throw new NotFoundException('Wishlist entry not found');
    }

    if (item.ActorId !== actorId) {
      throw new ForbiddenException('Unauthorized');
    }

    return this.prisma.wishlist.update({
      where: { Id: id },
      data: { Notes: notes },
    });
  }

  /**
   * Verificar si un item está en mi wishlist
   */
  async isInWishlist(actorId: string, targetId: string, targetType?: string): Promise<boolean> {
    const item = await this.prisma.wishlist.findFirst({
      where: {
        ActorId: actorId,
        TargetId: targetId,
        TargetType: this.normalizeTargetType(targetType),
      },
    });

    return !!item;
  }

  /**
   * Obtener usuarios que tienen un item en wishlist
   */
  async getUsersWithTargetInWishlist(targetId: string, targetType?: string) {
    return this.prisma.wishlist.findMany({
      where: {
        TargetId: targetId,
        TargetType: this.normalizeTargetType(targetType),
      },
    });
  }

  private async dispatchTrackerNotification(input: {
    recipientIds: string[];
    title: string;
    body: string;
    event: 'MATCH_FOUND' | 'AUTO_PURCHASE';
    targetId: string;
    offerId?: string;
  }) {
    fireAndForget(
      () =>
        dispatchSystemNotification(
          {
            recipientIds: input.recipientIds,
            type: input.event === 'AUTO_PURCHASE'
              ? NotificationType.TRACKER_AUTO_ACTION_EXECUTED
              : NotificationType.TRACKER_MATCH_FOUND,
            title: input.title,
            body: input.body,
            actionUrl: '/trading/wishlist',
            sendPush: true,
            pushData: {
              type: input.event,
              targetId: input.targetId,
              offerId: input.offerId,
            },
          },
          {
            notificationsBaseUrl: NOTIFICATIONS_INTERNAL_URL,
            systemApiKey: SYSTEM_API_KEY,
            logger: {
              warn: (message: string) => this.logger.warn(`[trading:wishlist:notifications] ${message}`),
            },
          },
        ),
      this.logger,
      'trading.wishlist.notify',
    );
  }
}
