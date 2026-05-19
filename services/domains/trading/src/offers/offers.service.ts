import {
    NotificationType,
} from '@collexionis/lib/enums';
import { dispatchSystemNotification } from '@collexionis/lib/nestjs';
import { fireAndForget } from '@collexionis/lib/utils';
import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { OfferStatus, OfferType, OwnershipStatus, TradingOffer } from '@collexionis/lib/prisma-client';
import { Prisma } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';
import { TransactionsService } from '../transactions/transactions.service';

const NOTIFICATIONS_INTERNAL_URL = process.env.NOTIFICATIONS_API_URL || 'http://localhost:3010';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';

export interface CreateOfferDto {
  fromUserId: string;
  toUserId: string;
  userItemId?: string;
  userCollectionId?: string;
  userItemVersionId?: string;
  offerType: OfferType;
  offeredUserItemIds?: string[]; // Para EXCHANGE
  offeredAmount?: number; // Para PURCHASE o BID
  currency?: string;
  message?: string;
}

export interface RespondOfferDto {
  status: 'ACCEPTED' | 'REJECTED';
  responseMessage?: string;
}

@Injectable()
export class OffersService {
  private readonly logger = new Logger(OffersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly transactionsService: TransactionsService,
  ) {}

  /**
   * Crear nueva oferta
   */
  async createOffer(dto: CreateOfferDto): Promise<TradingOffer> {
    // Validar UUIDs
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    if (!uuidRegex.test(dto.fromUserId)) {
      throw new BadRequestException('Invalid fromUserId format');
    }

    if (!uuidRegex.test(dto.toUserId)) {
      throw new BadRequestException('Invalid toUserId format');
    }

    // Validar que no sea autooferta
    if (dto.fromUserId === dto.toUserId) {
      throw new ForbiddenException('Cannot make offer to yourself');
    }

    // Validar que al menos uno de los IDs esté provisto
    if (!dto.userItemId && !dto.userCollectionId && !dto.userItemVersionId) {
      throw new BadRequestException('At least one of userItemId, userCollectionId, or userItemVersionId is required');
    }

    const targetAsset = await this.resolveTargetAsset(dto);
    if (targetAsset.ownerUserId !== dto.toUserId) {
      throw new ForbiddenException('Target asset is not owned by toUserId');
    }

    this.assertOfferTypeCompatibleWithTarget(dto.offerType, targetAsset.status);

    // Anti-spam: PURCHASE and EXCHANGE require a full-match between the
    // requester and the target. BID stays open by design (auctions are
    // competitive bids, not 1:1 negotiations). This mirrors the mobile
    // CTA gating in ItemShowcase.card.tsx so the rule is enforced at both
    // layers and cannot be bypassed by crafted API calls.
    await this.assertFullMatchOrThrow(dto, targetAsset);

    // Validar tipo de oferta
    if (dto.offerType === 'EXCHANGE' && (!dto.offeredUserItemIds || dto.offeredUserItemIds.length === 0)) {
      throw new BadRequestException('offeredUserItemIds is required for EXCHANGE offers');
    }

    if (dto.offerType === 'BID') {
      const hasMoney = dto.offeredAmount !== undefined && dto.offeredAmount > 0;
      const hasAssets = Boolean(dto.offeredUserItemIds && dto.offeredUserItemIds.length > 0);
      if (!hasMoney && !hasAssets) {
        throw new BadRequestException('BID offers require offeredAmount > 0 or at least one offeredUserItemId');
      }
    }

    if ((dto.offerType === 'EXCHANGE' || dto.offerType === 'BID') && dto.offeredUserItemIds?.length) {
      await this.assertOfferedAssetsOwnedByUser(dto.offeredUserItemIds, dto.fromUserId);
      await this.assertOfferedAssetsNotCommitted(dto.offeredUserItemIds, dto.fromUserId);
    }

    const shouldAutoAccept = await this.shouldAutoAccept(dto, targetAsset);
    const purchaseTerms = dto.offerType === 'PURCHASE'
      ? this.resolvePurchaseTerms(targetAsset)
      : null;

    const createdOffer = await this.prisma.$transaction(async (tx) => {
      const createdOffer = await tx.tradingOffer.create({
        data: {
          FromUserId: dto.fromUserId,
          ToUserId: dto.toUserId,
          UserItemId: dto.userItemId,
          UserCollectionId: dto.userCollectionId,
          UserItemVersionId: dto.userItemVersionId,
          OfferType: dto.offerType,
          OfferedUserItemIds: dto.offeredUserItemIds || [],
          OfferedAmount:
            dto.offerType === 'PURCHASE'
              ? purchaseTerms?.amount !== undefined
                ? new Prisma.Decimal(purchaseTerms.amount)
                : undefined
              : dto.offeredAmount !== undefined && dto.offeredAmount > 0
                ? new Prisma.Decimal(dto.offeredAmount)
                : undefined,
          Currency: dto.offerType === 'PURCHASE'
            ? purchaseTerms?.currency || 'USD'
            : dto.currency || 'USD',
          Message: dto.message,
          Status: shouldAutoAccept ? 'ACCEPTED' : 'PENDING',
          RespondedAt: shouldAutoAccept ? new Date() : undefined,
          RespondedBy: shouldAutoAccept ? dto.toUserId : undefined,
          ResponseMessage: shouldAutoAccept
            ? 'Auto-accepted by trading policy'
            : undefined,
        },
      });

      if (shouldAutoAccept) {
        await this.transactionsService.createFromAcceptedOfferTx(tx, createdOffer, true);
      }

      return createdOffer;
    });

    const offerItemsSummary = await this.buildOfferItemsSummary({
      targetRecordId: createdOffer.UserCollectionId || createdOffer.UserItemId || createdOffer.UserItemVersionId,
      offeredRecordIds: createdOffer.OfferedUserItemIds || [],
    });
    const offerBody = [
      `Recibiste una oferta de tipo ${dto.offerType.toLowerCase()}`,
      offerItemsSummary ? `Items: ${offerItemsSummary}` : undefined,
    ]
      .filter(Boolean)
      .join(' || ');

    await this.dispatchMarketNotification({
      recipientIds: [dto.toUserId],
      type: NotificationType.OFFER_RECEIVED,
      title: 'Nueva oferta recibida',
      body: offerBody,
      actionUrl: `/trading/offers/received`,
      pushData: {
        type: NotificationType.OFFER_RECEIVED,
        offerId: createdOffer.Id,
        offerType: createdOffer.OfferType,
      },
    });

    if (shouldAutoAccept) {
      const autoAcceptedBody = [
        'La operación pasó a confirmación de transacción.',
        offerItemsSummary ? `Items: ${offerItemsSummary}` : undefined,
      ]
        .filter(Boolean)
        .join(' || ');

      await this.dispatchMarketNotification({
        recipientIds: [dto.fromUserId],
        type: NotificationType.OFFER_ACCEPTED,
        title: 'Tu oferta fue aceptada automáticamente',
        body: autoAcceptedBody,
        actionUrl: '/trading/transactions',
        pushData: {
          type: NotificationType.OFFER_ACCEPTED,
          offerId: createdOffer.Id,
        },
      });

      await this.notifyTransactionPendingFromOffer(createdOffer.Id, dto.fromUserId, dto.toUserId);
    }

    return createdOffer;
  }

  /**
   * Obtener mis ofertas (como comprador/intercambiador)
   */
  async getMyOffers(userId: string, status?: OfferStatus) {
    const offers = await this.prisma.tradingOffer.findMany({
      where: {
        FromUserId: userId,
        ...(status ? { Status: status } : {}),
      },
      orderBy: { CreatedAt: 'desc' },
    });

    return this.enrichOffersWithAssetDetails(offers);
  }

  /**
   * Obtener ofertas recibidas (para mis items)
   */
  async getOffersReceived(userId: string, status?: OfferStatus) {
    const offers = await this.prisma.tradingOffer.findMany({
      where: {
        ToUserId: userId,
        ...(status ? { Status: status } : {}),
      },
      orderBy: { CreatedAt: 'desc' },
    });

    return this.enrichOffersWithAssetDetails(offers);
  }

  /**
   * Obtener una oferta específica
   */
  async getOfferById(id: string, actorId: string): Promise<TradingOffer> {
    const offer = await this.prisma.tradingOffer.findUnique({
      where: { Id: id },
    });

    if (!offer) {
      throw new NotFoundException('Offer not found');
    }

    if (offer.FromUserId !== actorId && offer.ToUserId !== actorId) {
      throw new ForbiddenException('Unauthorized - you are not a participant in this offer');
    }

    return offer;
  }

  /**
   * Responder a una oferta
   */
  async respondToOffer(
    id: string,
    respondingUserId: string,
    dto: RespondOfferDto
  ): Promise<TradingOffer> {
    const updated = await this.prisma.$transaction(async (tx) => {
      const offer = await tx.tradingOffer.findUnique({
        where: { Id: id },
      });

      if (!offer) {
        throw new NotFoundException('Offer not found');
      }

      if (offer.ToUserId !== respondingUserId) {
        throw new ForbiddenException('Unauthorized - you are not the recipient of this offer');
      }

      if (offer.Status !== 'PENDING') {
        throw new BadRequestException('Can only respond to pending offers');
      }

      const updated = await tx.tradingOffer.update({
        where: { Id: id },
        data: {
          Status: dto.status === 'ACCEPTED' ? 'ACCEPTED' : 'REJECTED',
          RespondedAt: new Date(),
          RespondedBy: respondingUserId,
          ResponseMessage: dto.responseMessage,
        },
      });

      if (
        updated.Status === 'ACCEPTED' &&
        (updated.OfferType === 'PURCHASE' || updated.OfferType === 'EXCHANGE' || updated.OfferType === 'BID')
      ) {
        await this.transactionsService.createFromAcceptedOfferTx(tx, updated, false);
      }

      return updated;
    });

    const responseType = updated.Status === 'ACCEPTED'
      ? NotificationType.OFFER_ACCEPTED
      : NotificationType.OFFER_REJECTED;

    const responseItemsSummary = await this.buildOfferItemsSummary({
      targetRecordId: updated.UserCollectionId || updated.UserItemId || updated.UserItemVersionId,
      offeredRecordIds: updated.OfferedUserItemIds || [],
    });
    const baseResponseBody = dto.responseMessage?.trim() || (updated.Status === 'ACCEPTED'
      ? 'La oferta fue aceptada por la contraparte.'
      : 'La oferta fue rechazada por la contraparte.');
    const responseBody = [
      baseResponseBody,
      responseItemsSummary ? `Items: ${responseItemsSummary}` : undefined,
    ]
      .filter(Boolean)
      .join(' || ');

    await this.dispatchMarketNotification({
      recipientIds: [updated.FromUserId],
      type: responseType,
      title: updated.Status === 'ACCEPTED' ? 'Tu oferta fue aceptada' : 'Tu oferta fue rechazada',
      body: responseBody,
      actionUrl: '/trading/offers/my-offers',
      pushData: {
        type: responseType,
        offerId: updated.Id,
      },
    });

    if (updated.Status === 'ACCEPTED') {
      await this.notifyTransactionPendingFromOffer(updated.Id, updated.FromUserId, updated.ToUserId);
    }

    return updated;
  }

  /**
   * Cancelar mi oferta
   */
  async cancelOffer(id: string, userId: string): Promise<TradingOffer> {
    const offer = await this.prisma.tradingOffer.findUnique({
      where: { Id: id },
    });

    if (!offer) {
      throw new NotFoundException('Offer not found');
    }

    if (offer.FromUserId !== userId) {
      throw new ForbiddenException('Unauthorized - you did not create this offer');
    }

    if (offer.Status !== 'PENDING') {
      throw new BadRequestException('Can only cancel pending offers');
    }

    return this.prisma.tradingOffer.update({
      where: { Id: id },
      data: { Status: 'CANCELLED' },
    });
  }

  /**
   * Obtener estadísticas de ofertas
   */
  async getOfferStats(userId: string) {
    const [sent, received] = await Promise.all([
      this.prisma.tradingOffer.groupBy({
        by: ['Status'],
        where: { FromUserId: userId },
        _count: true,
      }),
      this.prisma.tradingOffer.groupBy({
        by: ['Status'],
        where: { ToUserId: userId },
        _count: true,
      }),
    ]);

    return { sent, received };
  }

  private async notifyTransactionPendingFromOffer(
    offerId: string,
    initiatorId: string,
    counterpartyId: string,
  ): Promise<void> {
    const offer = await this.prisma.tradingOffer.findUnique({
      where: { Id: offerId },
      select: {
        UserCollectionId: true,
        UserItemId: true,
        UserItemVersionId: true,
        OfferedUserItemIds: true,
      },
    });
    const transaction = await this.prisma.tradingTransaction.findUnique({
      where: { OfferId: offerId },
      select: { Id: true },
    });

    const itemsSummary = offer
      ? await this.buildOfferItemsSummary({
          targetRecordId: offer.UserCollectionId || offer.UserItemId || offer.UserItemVersionId,
          offeredRecordIds: offer.OfferedUserItemIds || [],
        })
      : undefined;

    const pendingBody = [
      'La oferta fue aceptada y ahora falta confirmar la transacción.',
      itemsSummary ? `Items: ${itemsSummary}` : undefined,
    ]
      .filter(Boolean)
      .join(' || ');

    await this.dispatchMarketNotification({
      recipientIds: [initiatorId, counterpartyId],
      type: NotificationType.TRANSACTION_PENDING_CONFIRMATION,
      title: 'Transacción pendiente de confirmación',
      body: pendingBody,
      actionUrl: transaction?.Id ? `/trading/transactions/${transaction.Id}` : '/trading/transactions',
      pushData: {
        type: NotificationType.TRANSACTION_PENDING_CONFIRMATION,
        transactionId: transaction?.Id,
        offerId,
      },
    });
  }

  private async dispatchMarketNotification(input: {
    recipientIds: string[];
    type: NotificationType;
    title: string;
    body?: string;
    actionUrl?: string;
    pushData?: Record<string, unknown>;
  }): Promise<void> {
    const recipientIds = Array.from(new Set((input.recipientIds || []).filter(Boolean)));
    if (!recipientIds.length) return;

    fireAndForget(
      () =>
        dispatchSystemNotification(
          {
            recipientIds,
            type: input.type,
            title: input.title,
            body: input.body,
            actionUrl: input.actionUrl,
            sendPush: true,
            pushData: input.pushData,
          },
          {
            notificationsBaseUrl: NOTIFICATIONS_INTERNAL_URL,
            systemApiKey: SYSTEM_API_KEY,
            logger: {
              warn: (message: string) => this.logger.warn(`[trading:offers:notifications] ${message}`),
            },
          },
        ),
      this.logger,
      'trading.offers.notify',
    );
  }

  private async shouldAutoAccept(
    dto: CreateOfferDto,
    targetAsset: {
      type: 'collection' | 'item' | 'itemVersion';
      ownerUserId: string;
      entityId: string;
      status: OwnershipStatus;
      collectionId?: string;
      rarity?: string;
      valuationCurrency?: string;
      valuationCandidates?: Array<Prisma.Decimal | number | string | null>;
    },
  ): Promise<boolean> {
    if (dto.offerType === 'PURCHASE') {
      return true;
    }

    if (dto.offerType !== 'EXCHANGE') {
      return false;
    }

    const offeredIds = dto.offeredUserItemIds || [];
    if (offeredIds.length === 0) {
      return false;
    }

    if (targetAsset.status !== 'ForTrade') {
      return false;
    }

    if (!targetAsset.collectionId) {
      return false;
    }

    const targetRarityRank = this.getRarityRank(targetAsset.rarity);
    if (targetRarityRank === 0) {
      return false;
    }

    const resolvedOffered = await Promise.all(
      offeredIds.map((id) => this.resolveAssetByRecordId(id, dto.fromUserId)),
    );

    if (resolvedOffered.some((asset) => !asset)) {
      throw new BadRequestException('One or more offeredUserItemIds are invalid or not owned by fromUserId');
    }

    for (const offered of resolvedOffered) {
      const asset = offered!;
      if (!asset.collectionId || asset.collectionId !== targetAsset.collectionId) {
        return false;
      }
      const offeredRank = this.getRarityRank(asset.rarity);
      if (offeredRank === 0 || offeredRank < targetRarityRank) {
        return false;
      }
    }

    return true;
  }

  private async resolveTargetAsset(dto: CreateOfferDto) {
    const targetId = dto.userItemId || dto.userCollectionId || dto.userItemVersionId;
    if (!targetId) {
      throw new BadRequestException('Offer target is required');
    }

    const asset = await this.resolveAssetByRecordId(targetId);
    if (!asset) {
      throw new BadRequestException('Target asset not found');
    }

    return asset;
  }

  private async resolveAssetByRecordId(id: string, expectedOwnerId?: string) {
    const userCollection = await this.prisma.userCollection.findFirst({
      where: {
        Id: id,
        ...(expectedOwnerId ? { UserId: expectedOwnerId } : {}),
      },
      select: {
        Id: true,
        UserId: true,
        CollectionId: true,
        Status: true,
        PricePaid: true,
        Currency: true,
        CurrentEstimatedValue: true,
        collection: {
          select: {
            rarity: true,
          },
        },
      },
    });

    if (userCollection) {
      return {
        type: 'collection' as const,
        ownerUserId: userCollection.UserId,
        entityId: userCollection.CollectionId,
        status: userCollection.Status,
        collectionId: userCollection.CollectionId,
        rarity: userCollection.collection?.rarity || undefined,
        valuationCurrency: userCollection.Currency,
        valuationCandidates: [userCollection.CurrentEstimatedValue, userCollection.PricePaid],
      };
    }

    const userItem = await this.prisma.userItem.findFirst({
      where: {
        Id: id,
        ...(expectedOwnerId ? { UserId: expectedOwnerId } : {}),
      },
      select: {
        Id: true,
        UserId: true,
        ItemId: true,
        Status: true,
        PricePaid: true,
        Currency: true,
        CurrentEstimatedValue: true,
        item: {
          select: {
            collectionId: true,
            rarity: true,
          },
        },
      },
    });

    if (userItem) {
      return {
        type: 'item' as const,
        ownerUserId: userItem.UserId,
        entityId: userItem.ItemId,
        status: userItem.Status,
        collectionId: userItem.item?.collectionId || undefined,
        rarity: userItem.item?.rarity || undefined,
        valuationCurrency: userItem.Currency,
        valuationCandidates: [userItem.CurrentEstimatedValue, userItem.PricePaid],
      };
    }

    const userItemVersion = await this.prisma.userItemVersion.findFirst({
      where: {
        Id: id,
        ...(expectedOwnerId ? { UserId: expectedOwnerId } : {}),
      },
      select: {
        Id: true,
        UserId: true,
        ItemVersionId: true,
        Status: true,
        PricePaid: true,
        Currency: true,
        CurrentEstimatedValue: true,
        itemVersion: {
          select: {
            rarity: true,
            item: {
              select: {
                collectionId: true,
                rarity: true,
              },
            },
          },
        },
      },
    });

    if (userItemVersion) {
      return {
        type: 'itemVersion' as const,
        ownerUserId: userItemVersion.UserId,
        entityId: userItemVersion.ItemVersionId,
        status: userItemVersion.Status,
        collectionId: userItemVersion.itemVersion?.item?.collectionId || undefined,
        rarity:
          userItemVersion.itemVersion?.rarity ||
          userItemVersion.itemVersion?.item?.rarity ||
          undefined,
        valuationCurrency: userItemVersion.Currency,
        valuationCandidates: [userItemVersion.CurrentEstimatedValue, userItemVersion.PricePaid],
      };
    }

    return null;
  }

  private resolvePurchaseTerms(targetAsset: {
    valuationCurrency?: string;
    valuationCandidates?: Array<Prisma.Decimal | number | string | null>;
  }): { amount?: number; currency: string } {
    const currency = (targetAsset.valuationCurrency || 'USD').toUpperCase();
    const normalizedCurrency = /^[A-Z]{3}$/.test(currency) ? currency : 'USD';

    const candidates = targetAsset.valuationCandidates || [];
    for (const candidate of candidates) {
      const value = Number(candidate);
      if (Number.isFinite(value) && value > 0) {
        return { amount: value, currency: normalizedCurrency };
      }
    }

    return { currency: normalizedCurrency };
  }

  private getRarityRank(rarity?: string): number {
    if (!rarity) return 0;
    const normalized = rarity
      .toString()
      .trim()
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '');

    if (['common', 'comun', 'comun basica', 'base'].includes(normalized)) return 1;
    if (['uncommon', 'poco comun'].includes(normalized)) return 2;
    if (['rare', 'rara'].includes(normalized)) return 3;
    if (['very rare', 'muy rara', 'super rara', 'ultra rare'].includes(normalized)) return 4;
    if (['epic', 'epica'].includes(normalized)) return 5;
    if (['legendary', 'legendaria'].includes(normalized)) return 6;
    if (['mythic', 'mitica'].includes(normalized)) return 7;

    if (normalized.includes('legend')) return 6;
    if (normalized.includes('myth')) return 7;
    if (normalized.includes('epic')) return 5;
    if (normalized.includes('ultra')) return 4;
    if (normalized.includes('rare') || normalized.includes('rara')) return 3;
    if (normalized.includes('uncommon')) return 2;
    if (normalized.includes('common') || normalized.includes('comun')) return 1;

    return 0;
  }

  private async assertOfferedAssetsOwnedByUser(offeredIds: string[], ownerId: string): Promise<void> {
    const uniqueIds = [...new Set((offeredIds || []).filter(Boolean))];
    if (uniqueIds.length === 0) return;

    const resolved = await Promise.all(
      uniqueIds.map((id) => this.resolveAssetByRecordId(id, ownerId)),
    );

    if (resolved.some((asset) => !asset)) {
      throw new BadRequestException('One or more offeredUserItemIds are invalid or not owned by fromUserId');
    }
  }

  private async assertOfferedAssetsNotCommitted(offeredIds: string[], ownerId: string): Promise<void> {
    const uniqueIds = [...new Set((offeredIds || []).filter(Boolean))];
    if (uniqueIds.length === 0) return;

    const activeOffers = await this.prisma.tradingOffer.findMany({
      where: {
        FromUserId: ownerId,
        OfferedUserItemIds: { hasSome: uniqueIds },
        OR: [
          { Status: 'PENDING' },
          { Status: 'ACCEPTED', transaction: { is: null } },
          {
            Status: 'ACCEPTED',
            transaction: {
              is: {
                Status: { in: ['PENDING_CONFIRMATION', 'DISPUTED'] },
              },
            },
          },
        ],
      },
      select: {
        OfferedUserItemIds: true,
      },
    });

    if (!activeOffers.length) {
      return;
    }

    const committed = new Set<string>();
    for (const offer of activeOffers) {
      for (const itemId of offer.OfferedUserItemIds || []) {
        if (uniqueIds.includes(itemId)) {
          committed.add(itemId);
        }
      }
    }

    if (committed.size > 0) {
      throw new BadRequestException('One or more offeredUserItemIds are already committed in active offers');
    }
  }

  private async enrichOffersWithAssetDetails(offers: TradingOffer[]) {
    if (!offers.length) return offers;

    const targetIds = offers
      .map((offer) => offer.UserCollectionId || offer.UserItemId || offer.UserItemVersionId)
      .filter((id): id is string => Boolean(id));

    const offeredIds = offers.flatMap((offer) => offer.OfferedUserItemIds || []);
    const detailMap = await this.getAssetDetailsMapByRecordIds([...new Set([...targetIds, ...offeredIds])]);

    return offers.map((offer) => {
      const targetRecordId = offer.UserCollectionId || offer.UserItemId || offer.UserItemVersionId || null;
      const targetDetail = targetRecordId ? detailMap.get(targetRecordId) || null : null;
      const offeredDetails = (offer.OfferedUserItemIds || [])
        .map((recordId) => detailMap.get(recordId))
        .filter((detail): detail is NonNullable<typeof detail> => Boolean(detail));

      const offeredAssetsValue = offeredDetails.reduce((sum, detail) => {
        const value = Number(detail.estimatedValue || 0);
        return Number.isFinite(value) ? sum + value : sum;
      }, 0);
      const offeredAmountValue = Number(offer.OfferedAmount || 0);
      const totalOfferedValue = Number.isFinite(offeredAmountValue)
        ? offeredAssetsValue + Math.max(0, offeredAmountValue)
        : offeredAssetsValue;

      return {
        ...offer,
        targetRecordId,
        targetDetail,
        offeredDetails,
        totalOfferedValue,
      };
    });
  }

  private async getAssetDetailsMapByRecordIds(recordIds: string[]) {
    const uniqueIds = [...new Set(recordIds.filter(Boolean))];
    const detailMap = new Map<string, {
      type: 'collection' | 'item' | 'itemVersion';
      recordId: string;
      name: string;
      imageUrl?: string;
      tagName?: string;
      collectionName?: string;
      itemNumber?: string;
      rarity?: string;
      condition?: string;
      estimatedValue?: number;
      currency?: string;
      nickname?: string;
    }>();

    if (!uniqueIds.length) {
      return detailMap;
    }

    const [collections, items, itemVersions] = await Promise.all([
      this.prisma.userCollection.findMany({
        where: { Id: { in: uniqueIds } },
        select: {
          Id: true,
          Nickname: true,
          Condition: true,
          CurrentEstimatedValue: true,
          PricePaid: true,
          Currency: true,
          collection: {
            select: {
              name: true,
              imageUrl: true,
              thumbnailUrl: true,
              rarity: true,
              collectionTag: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.userItem.findMany({
        where: { Id: { in: uniqueIds } },
        select: {
          Id: true,
          Nickname: true,
          Condition: true,
          CurrentEstimatedValue: true,
          PricePaid: true,
          Currency: true,
          item: {
            select: {
              name: true,
              number: true,
              imageUrl: true,
              rarity: true,
              collection: {
                select: {
                  name: true,
                  collectionTag: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
      }),
      this.prisma.userItemVersion.findMany({
        where: { Id: { in: uniqueIds } },
        select: {
          Id: true,
          Nickname: true,
          Condition: true,
          CurrentEstimatedValue: true,
          PricePaid: true,
          Currency: true,
          itemVersion: {
            select: {
              versionName: true,
              imageUrl: true,
              rarity: true,
              item: {
                select: {
                  number: true,
                  name: true,
                  imageUrl: true,
                  rarity: true,
                  collection: {
                    select: {
                      name: true,
                      collectionTag: {
                        select: {
                          name: true,
                        },
                      },
                    },
                  },
                },
              },
            },
          },
        },
      }),
    ]);

    for (const row of collections) {
      detailMap.set(row.Id, {
        type: 'collection',
        recordId: row.Id,
        name: row.collection?.name || `Collection ${row.Id.slice(0, 8)}`,
        imageUrl: row.collection?.imageUrl || row.collection?.thumbnailUrl || undefined,
        tagName: row.collection?.collectionTag?.name || undefined,
        collectionName: row.collection?.name || undefined,
        rarity: row.collection?.rarity || undefined,
        condition: row.Condition,
        estimatedValue: row.CurrentEstimatedValue
          ? Number(row.CurrentEstimatedValue)
          : row.PricePaid
            ? Number(row.PricePaid)
            : undefined,
        currency: row.Currency || undefined,
        nickname: row.Nickname || undefined,
      });
    }

    for (const row of items) {
      detailMap.set(row.Id, {
        type: 'item',
        recordId: row.Id,
        name: row.item?.name || `Item ${row.Id.slice(0, 8)}`,
        imageUrl: row.item?.imageUrl || undefined,
        tagName: row.item?.collection?.collectionTag?.name || undefined,
        collectionName: row.item?.collection?.name || undefined,
        itemNumber: row.item?.number || undefined,
        rarity: row.item?.rarity || undefined,
        condition: row.Condition,
        estimatedValue: row.CurrentEstimatedValue
          ? Number(row.CurrentEstimatedValue)
          : row.PricePaid
            ? Number(row.PricePaid)
            : undefined,
        currency: row.Currency || undefined,
        nickname: row.Nickname || undefined,
      });
    }

    for (const row of itemVersions) {
      detailMap.set(row.Id, {
        type: 'itemVersion',
        recordId: row.Id,
        name: row.itemVersion?.versionName || row.itemVersion?.item?.name || `Version ${row.Id.slice(0, 8)}`,
        imageUrl: row.itemVersion?.imageUrl || row.itemVersion?.item?.imageUrl || undefined,
        tagName: row.itemVersion?.item?.collection?.collectionTag?.name || undefined,
        collectionName: row.itemVersion?.item?.collection?.name || undefined,
        itemNumber: row.itemVersion?.item?.number || undefined,
        rarity: row.itemVersion?.rarity || row.itemVersion?.item?.rarity || undefined,
        condition: row.Condition,
        estimatedValue: row.CurrentEstimatedValue
          ? Number(row.CurrentEstimatedValue)
          : row.PricePaid
            ? Number(row.PricePaid)
            : undefined,
        currency: row.Currency || undefined,
        nickname: row.Nickname || undefined,
      });
    }

    return detailMap;
  }

  private formatAssetLabel(detail: {
    type: 'collection' | 'item' | 'itemVersion';
    name: string;
    itemNumber?: string;
  }): string {
    if (detail.type === 'collection') {
      return String(detail.name || 'colección').trim();
    }
    const baseName = String(detail.name || 'item').trim();
    const number = String(detail.itemNumber || '').trim();
    return number ? `#${number} ${baseName}` : baseName;
  }

  private async buildOfferItemsSummary(input: {
    targetRecordId?: string | null;
    offeredRecordIds?: string[];
  }): Promise<string | undefined> {
    const targetRecordId = String(input.targetRecordId || '').trim();
    const offeredRecordIds = Array.from(new Set((input.offeredRecordIds || []).filter(Boolean)));
    const allIds = [...new Set([targetRecordId, ...offeredRecordIds].filter(Boolean))];
    if (!allIds.length) return undefined;

    const detailMap = await this.getAssetDetailsMapByRecordIds(allIds);
    const targetDetail = targetRecordId ? detailMap.get(targetRecordId) : undefined;
    const offeredDetails = offeredRecordIds
      .map((recordId) => detailMap.get(recordId))
      .filter((detail): detail is NonNullable<typeof detail> => Boolean(detail));

    const targetLabel = targetDetail ? this.formatAssetLabel(targetDetail) : '';
    const offeredLabels = offeredDetails.map((detail) => this.formatAssetLabel(detail));

    if (targetLabel && offeredLabels.length) {
      return `objetivo ${targetLabel} · oferta ${offeredLabels.slice(0, 2).join(', ')}${offeredLabels.length > 2 ? '…' : ''}`;
    }
    if (targetLabel) {
      return `objetivo ${targetLabel}`;
    }
    if (offeredLabels.length) {
      return `oferta ${offeredLabels.slice(0, 2).join(', ')}${offeredLabels.length > 2 ? '…' : ''}`;
    }
    return undefined;
  }

  private assertOfferTypeCompatibleWithTarget(
    offerType: OfferType,
    targetStatus: OwnershipStatus,
  ) {
    if (targetStatus === 'Trading') {
      throw new BadRequestException('Target asset is already in Trading and cannot receive new offers');
    }

    if (targetStatus === 'Unclassified') {
      throw new BadRequestException('Unclassified assets cannot be offered until classified');
    }

    if (offerType === 'PURCHASE' && targetStatus !== 'ForSale') {
      throw new BadRequestException('PURCHASE offers require target status ForSale');
    }

    if (offerType === 'EXCHANGE' && targetStatus !== 'ForTrade') {
      throw new BadRequestException('EXCHANGE offers require target status ForTrade');
    }

    if (offerType === 'BID' && targetStatus !== 'ForAuction') {
      throw new BadRequestException('BID offers require target status ForAuction');
    }
  }

  /**
   * Anti-spam: enforce full-match access for PURCHASE/EXCHANGE offers.
   *
   * Business rule (mirrored from the mobile CTA gating):
   *   - PURCHASE (ForSale): requester must wishlist the target asset.
   *   - EXCHANGE (ForTrade): mutual wishlist — requester wishlists the
   *     target AND the target owner wishlists at least one of the offered
   *     UserItems.
   *   - BID (ForAuction): no gate. Auctions are competitive by design.
   *
   * This prevents drive-by negotiation spam that would otherwise drown
   * the owner's inbox in irrelevant offers, while keeping the market
   * mechanic open for genuinely matched collectors.
   */
  private async assertFullMatchOrThrow(
    dto: CreateOfferDto,
    targetAsset: { type: 'collection' | 'item' | 'itemVersion'; entityId: string; ownerUserId: string },
  ): Promise<void> {
    if (dto.offerType === 'BID') return;

    const targetType: 'COLLECTION' | 'ITEM' | 'ITEM_VERSION' =
      targetAsset.type === 'collection'
        ? 'COLLECTION'
        : targetAsset.type === 'item'
          ? 'ITEM'
          : 'ITEM_VERSION';

    const requesterWishlist = await this.prisma.wishlist.findFirst({
      where: {
        ActorId: dto.fromUserId,
        TargetType: targetType,
        TargetId: targetAsset.entityId,
      },
      select: { Id: true },
    });

    if (!requesterWishlist) {
      throw new ForbiddenException(
        'Match required: this action is only available when you have a full match with the seller',
      );
    }

    if (dto.offerType !== 'EXCHANGE') return;

    // EXCHANGE: also require the target owner to wishlist at least one of
    // the offered UserItems. We resolve each offered UserItem to its
    // canonical ItemId (the granularity wishlists support for items).
    const offeredIds = dto.offeredUserItemIds || [];
    if (offeredIds.length === 0) return; // already guarded above for EXCHANGE

    const offeredItems = await this.prisma.userItem.findMany({
      where: { Id: { in: offeredIds }, UserId: dto.fromUserId },
      select: { ItemId: true },
    });
    const candidateItemIds = Array.from(
      new Set(offeredItems.map((row) => row.ItemId).filter(Boolean)),
    );

    if (candidateItemIds.length === 0) {
      throw new ForbiddenException(
        'Match required: none of the offered items are wishlisted by the owner',
      );
    }

    const ownerWishlistMatch = await this.prisma.wishlist.findFirst({
      where: {
        ActorId: targetAsset.ownerUserId,
        TargetType: 'ITEM',
        TargetId: { in: candidateItemIds },
      },
      select: { Id: true },
    });

    if (!ownerWishlistMatch) {
      throw new ForbiddenException(
        'Match required: none of the offered items are wishlisted by the owner',
      );
    }
  }
}

