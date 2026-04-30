import { NotificationType } from '@collexionis/lib/enums';
import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import { fireAndForget } from '@collexionis/lib/utils';
import { BadRequestException, ConflictException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { Wishlist, WishlistTargetType } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';

const NOTIFICATIONS_INTERNAL_URL = process.env.NOTIFICATIONS_API_URL || 'http://localhost:3010';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';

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

@Injectable()
export class WishlistService {
  private readonly logger = new Logger(WishlistService.name);

  constructor(private readonly prisma: PrismaService) {}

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

    return this.prisma.wishlist.update({
      where: { Id: id },
      data: {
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
