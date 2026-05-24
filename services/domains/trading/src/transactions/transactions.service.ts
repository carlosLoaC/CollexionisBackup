import {
    NotificationType,
} from '@collexionis/lib/enums';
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
import { Prisma, type OwnershipStatus, type TradingOffer, type TradingTransaction } from '@collexionis/lib/prisma-client';
import { PrismaService } from '../prisma.service';
import { applyMarketStatsIncrementally } from './market-stats-incremental.util';

const NOTIFICATIONS_INTERNAL_URL = process.env.NOTIFICATIONS_API_URL || 'http://localhost:3010';
const BILLING_INTERNAL_URL = process.env.BILLING_INTERNAL_URL || 'http://localhost:3013';
const SYSTEM_API_KEY = process.env.SYSTEM_API_KEY || '';

type ResolvedAsset = {
  assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
  assetRecordId: string;
  ownerUserId: string;
  status: OwnershipStatus;
};

type TransferInput = {
  assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
  assetRecordId: string;
  fromUserId: string;
  toUserId: string;
  previousStatus: OwnershipStatus;
};

type TransactionViewStatus = 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
type TransferViewStatus = 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
type DisputeViewStatus = 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED';

type GuideDeliveryMode = 'PRESENCIAL' | 'ENVIO';
type GuideDayStatus = 'VOY_EN_CAMINO' | 'SURGIO_PROBLEMA_REAGENDAR' | 'YA_EN_LUGAR' | 'ENTREGA_CONFIRMADA';

type MarketplaceCommissionRuntimeCounters = {
  AttemptTotal: number;
  RetryTotal: number;
  SuccessTotal: number;
  ErrorTotal: number;
  TimeoutTotal: number;
  TransientHttpTotal: number;
};

@Injectable()
export class TransactionsService {
  private readonly logger = new Logger(TransactionsService.name);
  private readonly commissionCounters: MarketplaceCommissionRuntimeCounters = {
    AttemptTotal: 0,
    RetryTotal: 0,
    SuccessTotal: 0,
    ErrorTotal: 0,
    TimeoutTotal: 0,
    TransientHttpTotal: 0,
  };

  constructor(private readonly prisma: PrismaService) {}

  getCommissionRuntimeCounters(): MarketplaceCommissionRuntimeCounters {
    return { ...this.commissionCounters };
  }

  private incrementCommissionCounter(counter: keyof MarketplaceCommissionRuntimeCounters): void {
    this.commissionCounters[counter] += 1;
  }

  private async sleep(ms: number): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve, ms));
  }

  private async postCommissionWithRetry(input: {
    sellerAuthUserId: string;
    saleAmountCop: number;
    offerId: string;
  }): Promise<Response> {
    const attempts = 3;
    const timeoutMs = 8_000;
    let lastError: unknown = null;

    this.incrementCommissionCounter('AttemptTotal');

    for (let attempt = 1; attempt <= attempts; attempt += 1) {
      const controller = new AbortController();
      const timeoutHandle = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const response = await fetch(`${BILLING_INTERNAL_URL}/api/economy/marketplace/commission`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(SYSTEM_API_KEY ? { 'x-system-api-key': SYSTEM_API_KEY } : {}),
          },
          body: JSON.stringify({
            authUserId: input.sellerAuthUserId,
            saleAmountCop: input.saleAmountCop,
            offerId: input.offerId,
            metadata: {
              source: 'trading.transactions.confirm',
              attempt,
            },
          }),
          signal: controller.signal,
        });
        clearTimeout(timeoutHandle);

        if (response.ok) return response;

        // Retry only transient statuses (cold start / overload / upstream hiccups).
        if ([408, 425, 429].includes(response.status) || response.status >= 500) {
          this.incrementCommissionCounter('TransientHttpTotal');
          lastError = new Error(`billing commission transient status=${response.status}`);
          if (attempt < attempts) {
            this.incrementCommissionCounter('RetryTotal');
            await this.sleep(300 * 2 ** (attempt - 1));
            continue;
          }
        }

        return response;
      } catch (error) {
        clearTimeout(timeoutHandle);
        if (error instanceof Error && error.name === 'AbortError') {
          this.incrementCommissionCounter('TimeoutTotal');
        }
        lastError = error;
        if (attempt < attempts) {
          this.incrementCommissionCounter('RetryTotal');
          await this.sleep(300 * 2 ** (attempt - 1));
          continue;
        }
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error('billing commission call failed after retries');
  }

  private async chargeMarketplaceCommissionOrThrow(input: {
    sellerAuthUserId: string;
    saleAmountCop: number;
    offerId: string;
  }): Promise<void> {
    let response: Response;
    try {
      response = await this.postCommissionWithRetry(input);
    } catch (error) {
      this.incrementCommissionCounter('ErrorTotal');
      throw error;
    }

    if (!response.ok) {
      const detail = await response.text().catch(() => '');
      this.incrementCommissionCounter('ErrorTotal');
      if (response.status >= 400 && response.status < 500) {
        throw new BadRequestException(
          detail || 'No fue posible cobrar la comisión de marketplace para completar la transacción.',
        );
      }
      throw new InternalServerErrorException(
        detail || 'Falló el cobro interno de comisión de marketplace.',
      );
    }

    this.incrementCommissionCounter('SuccessTotal');
  }

  private async resolveUserAliases(userId: string): Promise<string[]> {
    return [userId];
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
              warn: (message: string) => this.logger.warn(`[trading:transactions:notifications] ${message}`),
            },
          },
        ),
      this.logger,
      'trading.transactions.notify',
    );
  }

  private dispatchMarketPriceRecompute(input: {
    transactionId: string;
    itemId?: string | null;
    itemVersionId?: string | null;
    collectionId?: string | null;
    reason: string;
  }): void {
    fireAndForget(
      async () => {
        this.logger.log(
          `[trading] market-price recompute scheduled tx=${input.transactionId} item=${input.itemId || '-'} version=${input.itemVersionId || '-'} collection=${input.collectionId || '-'} reason=${input.reason}`,
        );
      },
      this.logger,
      'trading.transactions.market-price-recompute',
    );
  }

  async getAllTransactions(status?: TransactionViewStatus) {
    return this.prisma.tradingTransaction.findMany({
      where: status ? { Status: status } : undefined,
      include: {
        offer: true,
        transfers: {
          orderBy: { CreatedAt: 'asc' },
        },
        disputes: {
          orderBy: { CreatedAt: 'desc' },
        },
      },
      orderBy: { CreatedAt: 'desc' },
      take: 500,
    });
  }

  async getAllDisputes(status?: DisputeViewStatus) {
    return this.prisma.tradingDispute.findMany({
      where: status ? { Status: status } : undefined,
      include: {
        transaction: {
          include: {
            offer: true,
            transfers: {
              orderBy: { CreatedAt: 'asc' },
            },
          },
        },
      },
      orderBy: { CreatedAt: 'desc' },
      take: 500,
    });
  }

  async getMyTransactions(userId: string, status?: TransactionViewStatus) {
    const userAliases = await this.resolveUserAliases(userId);
    const transactions = await this.prisma.tradingTransaction.findMany({
      where: {
        OR: [{ InitiatorUserId: { in: userAliases } }, { CounterpartyUserId: { in: userAliases } }],
        ...(status ? { Status: status } : {}),
      },
      include: {
        offer: true,
        transfers: {
          orderBy: { CreatedAt: 'asc' },
        },
        disputes: {
          orderBy: { CreatedAt: 'desc' },
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });

    const enriched = await this.enrichTransactionsWithAssetDetails(transactions);
    return enriched.map((tx: any) => {
      const isSender = userAliases.includes(tx?.InitiatorUserId);
      const isReceiver = userAliases.includes(tx?.CounterpartyUserId);
      return {
        ...tx,
        viewerPerspective: isSender ? 'sender' : isReceiver ? 'receiver' : 'unknown',
      };
    });
  }

  async getMyTransfers(userId: string, status?: TransferViewStatus) {
    const userAliases = await this.resolveUserAliases(userId);
    const transfers = await this.prisma.tradingTransfer.findMany({
      where: {
        OR: [{ FromUserId: { in: userAliases } }, { ToUserId: { in: userAliases } }],
        ...(status ? { Status: status } : {}),
      },
      include: {
        transaction: {
          include: {
            offer: true,
          },
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });

    return this.enrichTransfersWithAssetDetails(transfers);
  }

  async getMyDisputes(userId: string, status?: DisputeViewStatus) {
    const userAliases = await this.resolveUserAliases(userId);
    return this.prisma.tradingDispute.findMany({
      where: {
        OR: [
          { OpenedByUserId: { in: userAliases } },
          { transaction: { InitiatorUserId: { in: userAliases } } },
          { transaction: { CounterpartyUserId: { in: userAliases } } },
        ],
        ...(status ? { Status: status } : {}),
      },
      include: {
        transaction: {
          include: {
            offer: true,
            transfers: {
              orderBy: { CreatedAt: 'asc' },
            },
          },
        },
      },
      orderBy: { CreatedAt: 'desc' },
    });
  }

  async getTransactionById(id: string, userId: string) {
    const userAliases = await this.resolveUserAliases(userId);
    const transaction = await this.prisma.tradingTransaction.findUnique({
      where: { Id: id },
      include: {
        offer: true,
        transfers: {
          orderBy: { CreatedAt: 'asc' },
        },
        disputes: {
          orderBy: { CreatedAt: 'desc' },
        },
      },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    if (!userAliases.includes(transaction.InitiatorUserId) && !userAliases.includes(transaction.CounterpartyUserId)) {
      throw new ForbiddenException('Unauthorized transaction access');
    }

    return transaction;
  }

  async getTransactionGuide(transactionId: string, userId: string) {
    const userAliases = await this.resolveUserAliases(userId);
    const transaction = await this.prisma.tradingTransaction.findUnique({
      where: { Id: transactionId },
      select: { Id: true, InitiatorUserId: true, CounterpartyUserId: true },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    if (!userAliases.includes(transaction.InitiatorUserId) && !userAliases.includes(transaction.CounterpartyUserId)) {
      throw new ForbiddenException('Unauthorized transaction access');
    }

    let thread = await this.prisma.tradingTransactionGuideThread.findUnique({
      where: { TransactionId: transactionId },
      include: {
        meetingPlace: true,
        messages: {
          orderBy: { CreatedAt: 'asc' },
        },
      },
    });

    if (!thread) {
      thread = await this.prisma.tradingTransactionGuideThread.create({
        data: {
          TransactionId: transactionId,
          CurrentStep: 'DELIVERY_MODE',
        },
        include: {
          meetingPlace: true,
          messages: true,
        },
      });

      await this.prisma.tradingTransactionGuideMessage.create({
        data: {
          ThreadId: thread.Id,
          TransactionId: transactionId,
          StepKey: 'DELIVERY_MODE',
          Kind: 'SYSTEM_PROMPT',
          PromptKey: 'select_delivery_mode',
          Payload: {
            options: ['PRESENCIAL', 'ENVIO'],
            recommended: 'PRESENCIAL',
          } as any,
        },
      });

      thread = await this.prisma.tradingTransactionGuideThread.findUnique({
        where: { TransactionId: transactionId },
        include: {
          meetingPlace: true,
          messages: {
            orderBy: { CreatedAt: 'asc' },
          },
        },
      });
    }

    return thread;
  }

  async answerTransactionGuide(
    transactionId: string,
    actorId: string,
    input: {
      stepKey: 'DELIVERY_MODE' | 'MEETING_ZONE' | 'MEETING_PLACE' | 'MEETING_DATE' | 'MEETING_TIME' | 'DAY_STATUS' | 'DELIVERY_CONFIRMATION';
      value: string;
      payload?: Record<string, unknown>;
    },
  ) {
    const thread = await this.getTransactionGuide(transactionId, actorId);

    const selection = await this.prisma.tradingTransactionGuideMessage.create({
      data: {
        ThreadId: thread!.Id,
        TransactionId: transactionId,
        ActorId: actorId,
        StepKey: input.stepKey,
        Kind: 'USER_SELECTION',
        SelectedValue: input.value,
        Payload: (input.payload || {}) as any,
      },
    });

    const patch: any = {};
    let nextStep: 'DELIVERY_MODE' | 'MEETING_ZONE' | 'MEETING_PLACE' | 'MEETING_DATE' | 'MEETING_TIME' | 'DAY_STATUS' | 'DELIVERY_CONFIRMATION' | null = null;

    if (input.stepKey === 'DELIVERY_MODE') {
      patch.DeliveryMode = input.value as GuideDeliveryMode;
      nextStep = 'MEETING_ZONE';
    } else if (input.stepKey === 'MEETING_ZONE') {
      patch.MeetingZone = input.value;
      nextStep = 'MEETING_PLACE';
    } else if (input.stepKey === 'MEETING_PLACE') {
      patch.MeetingPlaceId = input.payload?.meetingPlaceId as string | undefined;
      patch.MeetingPlaceText = input.value;
      nextStep = 'MEETING_DATE';
    } else if (input.stepKey === 'MEETING_DATE') {
      const parsedDate = new Date(input.value);
      if (Number.isNaN(parsedDate.getTime())) {
        throw new BadRequestException('Invalid meeting date');
      }
      patch.MeetingDate = parsedDate;
      nextStep = 'MEETING_TIME';
    } else if (input.stepKey === 'MEETING_TIME') {
      patch.MeetingTimeSlot = input.value;
      nextStep = 'DAY_STATUS';
    } else if (input.stepKey === 'DAY_STATUS') {
      patch.LastEvent = input.value as GuideDayStatus;
      if (input.value === 'SURGIO_PROBLEMA_REAGENDAR') {
        patch.FineApplied = true;
        nextStep = 'MEETING_DATE';
      } else if (input.value === 'ENTREGA_CONFIRMADA') {
        nextStep = 'DELIVERY_CONFIRMATION';
      }
    } else if (input.stepKey === 'DELIVERY_CONFIRMATION') {
      patch.LastEvent = 'ENTREGA_CONFIRMADA';
      patch.Status = 'COMPLETED';
      nextStep = null;
    }

    if (nextStep) {
      patch.CurrentStep = nextStep;
    }

    await this.prisma.tradingTransactionGuideThread.update({
      where: { Id: thread!.Id },
      data: patch,
    });

    if (nextStep) {
      await this.prisma.tradingTransactionGuideMessage.create({
        data: {
          ThreadId: thread!.Id,
          TransactionId: transactionId,
          StepKey: nextStep,
          Kind: 'SYSTEM_PROMPT',
          PromptKey: `next_${nextStep.toLowerCase()}`,
          Payload: {
            nextStep,
          } as any,
        },
      });
    }

    const txActors = await this.prisma.tradingTransaction.findUnique({
      where: { Id: transactionId },
      select: { InitiatorUserId: true, CounterpartyUserId: true },
    });

    await this.dispatchMarketNotification({
      recipientIds: txActors ? [txActors.InitiatorUserId, txActors.CounterpartyUserId] : [],
      type: NotificationType.TRANSACTION_GUIDE_UPDATED,
      title: 'Actualización de coordinación de entrega',
      body: `Se registró una selección para ${input.stepKey}`,
      actionUrl: `/trading/transactions/${transactionId}`,
      pushData: {
        type: NotificationType.TRANSACTION_GUIDE_UPDATED,
        transactionId,
        stepKey: input.stepKey,
        messageId: selection.Id,
      },
    });

    return this.getTransactionGuide(transactionId, actorId);
  }

  async listMeetingPlaces(city?: string, zone?: string) {
    return this.prisma.publicMeetingPlace.findMany({
      where: {
        IsActive: true,
        ...(city ? { City: city } : {}),
        ...(zone ? { Zone: zone } : {}),
      },
      orderBy: [{ IsSponsored: 'desc' }, { Name: 'asc' }],
      take: 100,
    });
  }

  async createFromAcceptedOfferTx(
    tx: Prisma.TransactionClient,
    offer: TradingOffer,
    autoAccepted = true,
  ) {
    const existing = await tx.tradingTransaction.findUnique({
      where: { OfferId: offer.Id },
      include: { transfers: true, disputes: true },
    });

    if (existing) {
      return existing;
    }

    if (offer.Status !== 'ACCEPTED') {
      throw new BadRequestException('Only accepted offers can create transactions');
    }

    if (offer.OfferType !== 'PURCHASE' && offer.OfferType !== 'EXCHANGE' && offer.OfferType !== 'BID') {
      throw new BadRequestException('Transactions are only supported for PURCHASE, EXCHANGE and BID offers');
    }

    const transfersToLock = await this.buildTransferInputsFromOfferTx(tx, offer);
    for (const transfer of transfersToLock) {
      await this.lockAssetForTradingTx(tx, transfer.assetType, transfer.assetRecordId);
    }

    const transaction = await tx.tradingTransaction.create({
      data: {
        OfferId: offer.Id,
        Type: offer.OfferType,
        Status: 'PENDING_CONFIRMATION',
        InitiatorUserId: offer.FromUserId,
        CounterpartyUserId: offer.ToUserId,
        InitiatorConfirmedAt: null,
        CounterpartyConfirmedAt: null,
        AutoAccepted: autoAccepted,
      },
    });

    await this.createPendingReceivingPlaceholdersTx(tx, transaction, transfersToLock);

    const result = await this.getTransactionSnapshotTx(tx, transaction.Id);
    if (!result) {
      throw new NotFoundException('Failed to retrieve created transaction');
    }
    return result;
  }

  /**
   * Snapshot the authoritative settled price from the offer onto the transaction
   * and denormalize catalog references (CollectionId/ItemId/ItemVersionId) so the
   * wiki market-price aggregator can GROUP BY without joins.
   *
   * STRICT BUSINESS RULE: only completed transactions with a real OfferedAmount
   * (PURCHASE/BID) contribute to market price stats. Inventory listings do NOT.
   * GIFT/EXCHANGE never carry a settled price.
   */
  private async snapshotSettledPriceTx(
    tx: Prisma.TransactionClient,
    transaction: TradingTransaction & { offer: TradingOffer },
  ): Promise<{
    hasSettledPrice: boolean;
    itemId: string | null;
    itemVersionId: string | null;
    collectionId: string | null;
  } | null> {
    try {
      const offer = transaction.offer;
      if (!offer) return null;

      const isMonetary = offer.OfferType === 'PURCHASE' || offer.OfferType === 'BID';
      const offeredAmount =
        offer.OfferedAmount != null ? Number(offer.OfferedAmount as any) : null;
      const hasSettledPrice = isMonetary && offeredAmount != null && offeredAmount > 0;

      // Resolve denormalized catalog refs from the offer's TARGET asset.
      let itemId: string | null = null;
      let itemVersionId: string | null = null;
      let collectionId: string | null = null;

      if (offer.UserItemId) {
        const ui = await tx.userItem.findUnique({
          where: { Id: offer.UserItemId },
          select: { ItemId: true, ItemVersionId: true, item: { select: { collectionId: true } } },
        });
        if (ui) {
          itemId = ui.ItemId;
          itemVersionId = ui.ItemVersionId || null;
          collectionId = ui.item?.collectionId || null;
        }
      } else if (offer.UserItemVersionId) {
        const uv = await tx.userItemVersion.findUnique({
          where: { Id: offer.UserItemVersionId },
          select: {
            ItemVersionId: true,
            itemVersion: {
              select: {
                itemId: true,
                item: { select: { collectionId: true } },
              },
            },
          },
        });
        if (uv) {
          itemVersionId = uv.ItemVersionId;
          itemId = uv.itemVersion?.itemId || null;
          collectionId = uv.itemVersion?.item?.collectionId || null;
        }
      } else if (offer.UserCollectionId) {
        const uc = await tx.userCollection.findUnique({
          where: { Id: offer.UserCollectionId },
          select: { CollectionId: true },
        });
        if (uc) collectionId = uc.CollectionId;
      }

      const completedAt = new Date();
      await tx.tradingTransaction.update({
        where: { Id: transaction.Id },
        data: {
          SettledPrice: hasSettledPrice ? (offeredAmount as any) : null,
          SettledCurrency: hasSettledPrice ? offer.Currency : null,
          SettledAt: hasSettledPrice ? completedAt : null,
          CollectionId: collectionId,
          ItemId: itemId,
          ItemVersionId: itemVersionId,
        },
      });

      return { hasSettledPrice, itemId, itemVersionId, collectionId };
    } catch (err) {
      this.logger.warn(
        `[trading] snapshotSettledPriceTx failed for transaction=${transaction.Id}: ${String(err)}`,
      );
      return null;
    }
  }

  /**
   * Called after a dispute is resolved. If no other OPEN disputes remain on the
   * transaction, clears HasUnresolvedDispute so the aggregator can include it.
   * When the transaction is COMPLETED, dispatches a market-price recompute so
   * stats reflect the new dispute-free state. Always best-effort.
   */
  private async clearUnresolvedDisputeIfNoneOpen(
    tx: Prisma.TransactionClient,
    transactionId: string,
  ): Promise<void> {
    const stillOpen = await tx.tradingDispute.findFirst({
      where: { TransactionId: transactionId, Status: 'OPEN' },
      select: { Id: true },
    });
    if (stillOpen) return;
    const updated = await tx.tradingTransaction.update({
      where: { Id: transactionId },
      data: { HasUnresolvedDispute: false },
      select: {
        Id: true,
        Status: true,
        ItemId: true,
        ItemVersionId: true,
        CollectionId: true,
      },
    });
    if (updated.Status === 'COMPLETED') {
      this.dispatchMarketPriceRecompute({
        transactionId: updated.Id,
        itemId: updated.ItemId,
        itemVersionId: updated.ItemVersionId,
        collectionId: updated.CollectionId,
        reason: 'DISPUTE_CLEARED_COMPLETED_TX',
      });
    }
  }

  async confirmTransaction(transactionId: string, userId: string) {
    const userAliases = await this.resolveUserAliases(userId);
    return this.prisma.$transaction(async (tx) => {
      const transaction = await tx.tradingTransaction.findUnique({
        where: { Id: transactionId },
        include: {
          offer: true,
          transfers: {
            orderBy: { CreatedAt: 'asc' },
          },
        },
      });

      if (!transaction) {
        throw new NotFoundException('Transaction not found');
      }

      const isInitiator = userAliases.includes(transaction.InitiatorUserId);
      const isCounterparty = userAliases.includes(transaction.CounterpartyUserId);

      if (!isInitiator && !isCounterparty) {
        throw new ForbiddenException('Unauthorized transaction access');
      }

      if (transaction.Status !== 'PENDING_CONFIRMATION') {
        throw new BadRequestException('Only pending transactions can be confirmed');
      }

      const confirmationPatch: Prisma.TradingTransactionUpdateInput = {};
      if (isInitiator && !transaction.InitiatorConfirmedAt) {
        confirmationPatch.InitiatorConfirmedAt = new Date();
      }
      if (isCounterparty && !transaction.CounterpartyConfirmedAt) {
        confirmationPatch.CounterpartyConfirmedAt = new Date();
      }

      const updatedTransaction =
        Object.keys(confirmationPatch).length > 0
          ? await tx.tradingTransaction.update({
              where: { Id: transactionId },
              data: confirmationPatch,
              include: {
                offer: true,
                transfers: {
                  orderBy: { CreatedAt: 'asc' },
                },
              },
            })
          : transaction;

      const bothConfirmed =
        Boolean(updatedTransaction.InitiatorConfirmedAt) &&
        Boolean(updatedTransaction.CounterpartyConfirmedAt);

      if (!bothConfirmed) {
        const snapshot = await this.getTransactionSnapshotTx(tx, transactionId);
        const waitingRecipientId = isInitiator
          ? transaction.CounterpartyUserId
          : transaction.InitiatorUserId;

        void this.dispatchMarketNotification({
          recipientIds: [waitingRecipientId],
          type: NotificationType.TRANSACTION_PENDING_CONFIRMATION,
          title: 'Confirmación pendiente en una transacción',
          body: 'La otra parte ya confirmó. Falta tu confirmación para completar la operación.',
          actionUrl: `/trading/transactions/${transactionId}`,
          pushData: {
            type: NotificationType.TRANSACTION_PENDING_CONFIRMATION,
            transactionId,
            waitingFor: waitingRecipientId,
          },
        });

        return snapshot;
      }

      if (updatedTransaction.transfers.length === 0) {
        const transfers = await this.buildTransferInputsFromOfferTx(tx, updatedTransaction.offer);
        const now = new Date();

        await tx.tradingTransfer.createMany({
          data: transfers.map((transfer) => ({
            TransactionId: updatedTransaction.Id,
            AssetType: transfer.assetType,
            AssetRecordId: transfer.assetRecordId,
            FromUserId: transfer.fromUserId,
            ToUserId: transfer.toUserId,
            PreviousStatus: transfer.previousStatus,
            Status: 'COMPLETED',
            OwnerConfirmedAt: now,
            RecipientConfirmedAt: now,
            CompletedAt: now,
          })),
        });

        for (const transfer of transfers) {
          await this.executeTransferTx(tx, updatedTransaction, {
            AssetType: transfer.assetType,
            AssetRecordId: transfer.assetRecordId,
            FromUserId: transfer.fromUserId,
            ToUserId: transfer.toUserId,
          });
        }
      }

      await tx.tradingTransaction.update({
        where: { Id: transactionId },
        data: {
          Status: 'COMPLETED',
          CompletedAt: new Date(),
        },
      });

      // Snapshot settled price + denormalize catalog refs for market-price aggregation.
      // STRICT: only PURCHASE/BID transactions with a real OfferedAmount carry market signal.
      const settledRefs = await this.snapshotSettledPriceTx(tx, updatedTransaction);

      // Event-sourced incremental market stats — runs in the SAME prisma tx,
      // O(1) delta over Collection/Item/ItemVersion accumulators. No HTTP hop,
      // no aggregate scan, no cascade chain. The monthly cron reconciles drift.
      if (settledRefs && settledRefs.hasSettledPrice) {
        const offer = updatedTransaction.offer;
        const price = Number(offer?.OfferedAmount as any);
        const currency = String(offer?.Currency || 'USD');
        if (Number.isFinite(price) && price > 0) {
          const isPurchaseLike = offer?.OfferType === 'PURCHASE' || offer?.OfferType === 'BID';
          if (isPurchaseLike && currency.toUpperCase() === 'COP') {
            await this.chargeMarketplaceCommissionOrThrow({
              sellerAuthUserId: updatedTransaction.CounterpartyUserId,
              saleAmountCop: Math.round(price),
              offerId: updatedTransaction.OfferId,
            });
          }

          try {
            await applyMarketStatsIncrementally(tx, {
              transactionId,
              price,
              currency,
              occurredAt: new Date(),
              itemVersionId: settledRefs.itemVersionId,
              itemId: settledRefs.itemId,
              collectionId: settledRefs.collectionId,
            });
          } catch (err) {
            this.logger.warn(
              `[trading] applyMarketStatsIncrementally failed for tx=${transactionId}: ${String(err)}`,
            );
          }
        }
      }

      const snapshot = await this.getTransactionSnapshotTx(tx, transactionId);

      void this.dispatchMarketNotification({
        recipientIds: [updatedTransaction.InitiatorUserId, updatedTransaction.CounterpartyUserId],
        type: NotificationType.TRANSACTION_COMPLETED,
        title: 'Transacción completada',
        body: 'Ambas partes confirmaron y la operación se completó correctamente.',
        actionUrl: `/trading/transactions/${transactionId}`,
        pushData: {
          type: NotificationType.TRANSACTION_COMPLETED,
          transactionId,
          offerId: updatedTransaction.OfferId,
        },
      });

      return snapshot;
    });
  }

  async confirmTransfer(transactionId: string, transferId: string, userId: string) {
    void transferId;
    return this.confirmTransaction(transactionId, userId);
  }

  async cancelTransaction(transactionId: string, userId: string, reason: string) {
    if (!reason?.trim()) {
      throw new BadRequestException('Cancellation reason is required');
    }

    const userAliases = await this.resolveUserAliases(userId);

    return this.prisma.$transaction(async (tx) => {
      const transaction = await tx.tradingTransaction.findUnique({
        where: { Id: transactionId },
        include: {
          transfers: true,
        },
      });

      if (!transaction) {
        throw new NotFoundException('Transaction not found');
      }

      if (!userAliases.includes(transaction.InitiatorUserId) && !userAliases.includes(transaction.CounterpartyUserId)) {
        throw new ForbiddenException('Unauthorized transaction access');
      }

      if (transaction.Status === 'CANCELLED') {
        return this.getTransactionSnapshotTx(tx, transactionId);
      }

      if (transaction.Status === 'COMPLETED') {
        throw new BadRequestException('Completed transactions cannot be cancelled directly. Open dispute instead.');
      }

      const hasCompletedTransfers = transaction.transfers.some((transfer) => transfer.Status === 'COMPLETED');
      if (hasCompletedTransfers) {
        throw new BadRequestException('Cannot cancel transaction with completed transfers. Open dispute instead.');
      }

      await this.cancelTransactionTx(tx, transactionId, reason);

      const snapshot = await this.getTransactionSnapshotTx(tx, transactionId);
      if (snapshot) {
        void this.dispatchMarketNotification({
          recipientIds: [snapshot.InitiatorUserId, snapshot.CounterpartyUserId],
          type: NotificationType.TRANSACTION_CANCELLED,
          title: 'Transacción cancelada',
          body: reason,
          actionUrl: `/trading/transactions/${transactionId}`,
          pushData: {
            type: NotificationType.TRANSACTION_CANCELLED,
            transactionId,
          },
        });
      }

      return snapshot;
    });
  }

  async openDispute(transactionId: string, userId: string, reason: string) {
    if (!reason?.trim()) {
      throw new BadRequestException('Dispute reason is required');
    }

    const userAliases = await this.resolveUserAliases(userId);

    return this.prisma.$transaction(async (tx) => {
      const transaction = await tx.tradingTransaction.findUnique({
        where: { Id: transactionId },
      });

      if (!transaction) {
        throw new NotFoundException('Transaction not found');
      }

      if (!userAliases.includes(transaction.InitiatorUserId) && !userAliases.includes(transaction.CounterpartyUserId)) {
        throw new ForbiddenException('Unauthorized transaction access');
      }

      if (transaction.Status === 'CANCELLED') {
        throw new BadRequestException('Cancelled transactions cannot be disputed');
      }

      const existingOpen = await tx.tradingDispute.findFirst({
        where: {
          TransactionId: transactionId,
          Status: 'OPEN',
        },
      });

      if (existingOpen) {
        return existingOpen;
      }

      const dispute = await tx.tradingDispute.create({
        data: {
          TransactionId: transactionId,
          OpenedByUserId: userId,
          Reason: reason.trim(),
          Status: 'OPEN',
        },
      });

      // Always flag the transaction as having an unresolved dispute so the
      // market-price aggregator filters it out (even when Status='COMPLETED').
      await tx.tradingTransaction.update({
        where: { Id: transactionId },
        data: { HasUnresolvedDispute: true },
      });

      if (transaction.Status === 'COMPLETED') {
        this.dispatchMarketPriceRecompute({
          transactionId,
          itemId: (transaction as any).ItemId ?? null,
          itemVersionId: (transaction as any).ItemVersionId ?? null,
          collectionId: (transaction as any).CollectionId ?? null,
          reason: 'DISPUTE_OPENED_COMPLETED_TX',
        });
      }

      if (transaction.Status !== 'COMPLETED') {
        await tx.tradingTransaction.update({
          where: { Id: transactionId },
          data: { Status: 'DISPUTED' },
        });

        await tx.tradingTransfer.updateMany({
          where: {
            TransactionId: transactionId,
            Status: 'PENDING_CONFIRMATION',
          },
          data: {
            Status: 'DISPUTED',
          },
        });
      }

      const counterpartId = transaction.InitiatorUserId === userId
        ? transaction.CounterpartyUserId
        : transaction.InitiatorUserId;

      void this.dispatchMarketNotification({
        recipientIds: [counterpartId],
        type: NotificationType.TRANSACTION_DISPUTED_OPENED,
        title: 'Se abrió una disputa en una transacción',
        body: reason.trim(),
        actionUrl: `/trading/transactions/${transactionId}`,
        pushData: {
          type: NotificationType.TRANSACTION_DISPUTED_OPENED,
          transactionId,
          disputeId: dispute.Id,
        },
      });

      return dispute;
    });
  }

  async resolveDispute(
    disputeId: string,
    resolverUserId: string,
    action: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT',
    notes?: string,
  ) {
    const resolverAliases = await this.resolveUserAliases(resolverUserId);
    return this.prisma.$transaction(async (tx) => {
      const dispute = await tx.tradingDispute.findUnique({
        where: { Id: disputeId },
      });

      if (!dispute) {
        throw new NotFoundException('Dispute not found');
      }

      if (dispute.Status !== 'OPEN') {
        throw new BadRequestException('Dispute is already resolved');
      }

      const transaction = await tx.tradingTransaction.findUnique({
        where: { Id: dispute.TransactionId },
        include: { transfers: true },
      });

      if (!transaction) {
        throw new NotFoundException('Transaction not found');
      }

      if (!resolverAliases.includes(transaction.InitiatorUserId) && !resolverAliases.includes(transaction.CounterpartyUserId)) {
        throw new ForbiddenException('Unauthorized dispute resolution');
      }

      if (action === 'CANCEL_TRANSACTION') {
        await this.cancelTransactionTx(tx, transaction.Id, notes?.trim() || 'Cancelled through dispute resolution');

        await tx.tradingDispute.update({
          where: { Id: disputeId },
          data: {
            Status: 'RESOLVED',
            ResolutionAction: action,
            ResolutionNotes: notes,
            ResolvedByUserId: resolverUserId,
            ResolvedAt: new Date(),
          },
        });

        await this.clearUnresolvedDisputeIfNoneOpen(tx, transaction.Id);
        return this.getTransactionSnapshotTx(tx, transaction.Id);
      }

      if (action === 'RESUME') {
        await tx.tradingTransaction.update({
          where: { Id: transaction.Id },
          data: {
            Status: transaction.Status === 'COMPLETED' ? 'COMPLETED' : 'PENDING_CONFIRMATION',
          },
        });

        if (transaction.Status !== 'COMPLETED') {
          await tx.tradingTransfer.updateMany({
            where: {
              TransactionId: transaction.Id,
              Status: 'DISPUTED',
            },
            data: {
              Status: 'PENDING_CONFIRMATION',
            },
          });
        }

        await tx.tradingDispute.update({
          where: { Id: disputeId },
          data: {
            Status: 'RESOLVED',
            ResolutionAction: action,
            ResolutionNotes: notes,
            ResolvedByUserId: resolverUserId,
            ResolvedAt: new Date(),
          },
        });

        await this.clearUnresolvedDisputeIfNoneOpen(tx, transaction.Id);
        return this.getTransactionSnapshotTx(tx, transaction.Id);
      }

      await tx.tradingDispute.update({
        where: { Id: disputeId },
        data: {
          Status: 'REJECTED',
          ResolutionAction: action,
          ResolutionNotes: notes,
          ResolvedByUserId: resolverUserId,
          ResolvedAt: new Date(),
        },
      });

      await tx.tradingTransaction.update({
        where: { Id: transaction.Id },
        data: {
          Status: transaction.Status === 'COMPLETED' ? 'COMPLETED' : 'PENDING_CONFIRMATION',
        },
      });

      if (transaction.Status !== 'COMPLETED') {
        await tx.tradingTransfer.updateMany({
          where: {
            TransactionId: transaction.Id,
            Status: 'DISPUTED',
          },
          data: {
            Status: 'PENDING_CONFIRMATION',
          },
        });
      }

      await this.clearUnresolvedDisputeIfNoneOpen(tx, transaction.Id);
      return this.getTransactionSnapshotTx(tx, transaction.Id);
    });
  }

  async resolveDisputeAsSystem(
    disputeId: string,
    resolverActorId: string,
    action: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT',
    notes?: string,
  ) {
    return this.prisma.$transaction(async (tx) => {
      const dispute = await tx.tradingDispute.findUnique({
        where: { Id: disputeId },
      });

      if (!dispute) {
        throw new NotFoundException('Dispute not found');
      }

      if (dispute.Status !== 'OPEN') {
        throw new BadRequestException('Dispute is already resolved');
      }

      const transaction = await tx.tradingTransaction.findUnique({
        where: { Id: dispute.TransactionId },
        include: { transfers: true },
      });

      if (!transaction) {
        throw new NotFoundException('Transaction not found');
      }

      if (action === 'CANCEL_TRANSACTION') {
        await this.cancelTransactionTx(tx, transaction.Id, notes?.trim() || 'Cancelled by SYSTEM moderation');

        await tx.tradingDispute.update({
          where: { Id: disputeId },
          data: {
            Status: 'RESOLVED',
            ResolutionAction: action,
            ResolutionNotes: notes,
            ResolvedByUserId: resolverActorId,
            ResolvedAt: new Date(),
          },
        });

        await this.clearUnresolvedDisputeIfNoneOpen(tx, transaction.Id);
        return this.getTransactionSnapshotTx(tx, transaction.Id);
      }

      if (action === 'RESUME') {
        await tx.tradingTransaction.update({
          where: { Id: transaction.Id },
          data: {
            Status: transaction.Status === 'COMPLETED' ? 'COMPLETED' : 'PENDING_CONFIRMATION',
          },
        });

        if (transaction.Status !== 'COMPLETED') {
          await tx.tradingTransfer.updateMany({
            where: {
              TransactionId: transaction.Id,
              Status: 'DISPUTED',
            },
            data: {
              Status: 'PENDING_CONFIRMATION',
            },
          });
        }

        await tx.tradingDispute.update({
          where: { Id: disputeId },
          data: {
            Status: 'RESOLVED',
            ResolutionAction: action,
            ResolutionNotes: notes,
            ResolvedByUserId: resolverActorId,
            ResolvedAt: new Date(),
          },
        });

        await this.clearUnresolvedDisputeIfNoneOpen(tx, transaction.Id);
        return this.getTransactionSnapshotTx(tx, transaction.Id);
      }

      await tx.tradingDispute.update({
        where: { Id: disputeId },
        data: {
          Status: 'REJECTED',
          ResolutionAction: action,
          ResolutionNotes: notes,
          ResolvedByUserId: resolverActorId,
          ResolvedAt: new Date(),
        },
      });

      await tx.tradingTransaction.update({
        where: { Id: transaction.Id },
        data: {
          Status: transaction.Status === 'COMPLETED' ? 'COMPLETED' : 'PENDING_CONFIRMATION',
        },
      });

      if (transaction.Status !== 'COMPLETED') {
        await tx.tradingTransfer.updateMany({
          where: {
            TransactionId: transaction.Id,
            Status: 'DISPUTED',
          },
          data: {
            Status: 'PENDING_CONFIRMATION',
          },
        });
      }

      await this.clearUnresolvedDisputeIfNoneOpen(tx, transaction.Id);
      return this.getTransactionSnapshotTx(tx, transaction.Id);
    });
  }

  private async cancelTransactionTx(
    tx: Prisma.TransactionClient,
    transactionId: string,
    reason: string,
  ) {
    const transaction = await tx.tradingTransaction.findUnique({
      where: { Id: transactionId },
      include: {
        offer: true,
        transfers: true,
      },
    });

    if (!transaction) {
      throw new NotFoundException('Transaction not found');
    }

    const completedCount = transaction.transfers.filter((transfer) => transfer.Status === 'COMPLETED').length;
    if (completedCount > 0) {
      throw new BadRequestException('Cannot rollback completed transfers automatically');
    }

    await tx.tradingTransaction.update({
      where: { Id: transactionId },
      data: {
        Status: 'CANCELLED',
        CompletedAt: new Date(),
      },
    });

    await tx.tradingTransfer.updateMany({
      where: {
        TransactionId: transactionId,
        Status: { in: ['PENDING_CONFIRMATION', 'DISPUTED'] },
      },
      data: {
        Status: 'CANCELLED',
      },
    });

    for (const transfer of transaction.transfers) {
      if (transfer.Status === 'COMPLETED') {
        continue;
      }
      await this.restoreAssetStatusTx(
        tx,
        transfer.AssetType,
        transfer.AssetRecordId,
        transfer.PreviousStatus,
      );
    }

    await tx.tradingOffer.update({
      where: { Id: transaction.offer.Id },
      data: {
        Status: 'CANCELLED',
        ResponseMessage: reason,
      },
    });
  }

  private async getTransactionSnapshotTx(tx: Prisma.TransactionClient, transactionId: string) {
    return tx.tradingTransaction.findUnique({
      where: { Id: transactionId },
      include: {
        offer: true,
        transfers: {
          orderBy: { CreatedAt: 'asc' },
        },
        disputes: {
          orderBy: { CreatedAt: 'desc' },
        },
      },
    });
  }

  private async enrichTransactionsWithAssetDetails(transactions: any[]) {
    if (!transactions.length) return transactions;

    const targetIds = transactions
      .map((tx) => tx?.offer?.UserCollectionId || tx?.offer?.UserItemId || tx?.offer?.UserItemVersionId)
      .filter((id): id is string => Boolean(id));
    const transferIds = transactions.flatMap((tx) => (tx?.transfers || []).map((tr: any) => tr?.AssetRecordId)).filter(Boolean);
    const offeredIds = transactions.flatMap((tx) => tx?.offer?.OfferedUserItemIds || []);

    const detailMap = await this.getAssetDetailsMapByRecordIds([
      ...new Set([...targetIds, ...transferIds, ...offeredIds]),
    ]);

    return transactions.map((tx) => {
      const targetRecordId = tx?.offer?.UserCollectionId || tx?.offer?.UserItemId || tx?.offer?.UserItemVersionId || null;
      const offerTargetDetail = targetRecordId ? detailMap.get(targetRecordId) || null : null;
      const offeredDetails = (tx?.offer?.OfferedUserItemIds || [])
        .map((recordId: string) => detailMap.get(recordId))
        .filter((detail: any) => Boolean(detail));
      const transferDetails = (tx?.transfers || []).map((transfer: any) => ({
        ...transfer,
        assetDetail: detailMap.get(transfer.AssetRecordId) || null,
      }));

      return {
        ...tx,
        offerTargetDetail,
        offeredDetails,
        transfers: transferDetails,
      };
    });
  }

  private async enrichTransfersWithAssetDetails(transfers: any[]) {
    if (!transfers.length) return transfers;

    const transferIds = transfers.map((tr) => tr?.AssetRecordId).filter((id): id is string => Boolean(id));
    const targetIds = transfers
      .map((tr) => tr?.transaction?.offer?.UserCollectionId || tr?.transaction?.offer?.UserItemId || tr?.transaction?.offer?.UserItemVersionId)
      .filter((id): id is string => Boolean(id));
    const offeredIds = transfers.flatMap((tr) => tr?.transaction?.offer?.OfferedUserItemIds || []);

    const detailMap = await this.getAssetDetailsMapByRecordIds([
      ...new Set([...transferIds, ...targetIds, ...offeredIds]),
    ]);

    return transfers.map((transfer) => {
      const targetRecordId =
        transfer?.transaction?.offer?.UserCollectionId ||
        transfer?.transaction?.offer?.UserItemId ||
        transfer?.transaction?.offer?.UserItemVersionId ||
        null;

      return {
        ...transfer,
        assetDetail: detailMap.get(transfer.AssetRecordId) || null,
        offerTargetDetail: targetRecordId ? detailMap.get(targetRecordId) || null : null,
        offeredDetails: (transfer?.transaction?.offer?.OfferedUserItemIds || [])
          .map((recordId: string) => detailMap.get(recordId))
          .filter((detail: any) => Boolean(detail)),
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
              collectionTag: { select: { name: true } },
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
                  collectionTag: { select: { name: true } },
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
                      collectionTag: { select: { name: true } },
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

  private async resolveOfferTarget(tx: Prisma.TransactionClient, offer: TradingOffer): Promise<ResolvedAsset> {
    const targetId = offer.UserCollectionId || offer.UserItemId || offer.UserItemVersionId;

    if (!targetId) {
      throw new BadRequestException('Offer target is missing');
    }

    const asset = await this.resolveAssetByRecordId(tx, targetId, offer.ToUserId);

    if (!asset) {
      throw new BadRequestException('Target asset not found or not owned by recipient');
    }

    return asset;
  }

  private async buildTransferInputsFromOfferTx(
    tx: Prisma.TransactionClient,
    offer: TradingOffer,
  ): Promise<TransferInput[]> {
    const targetAsset = await this.resolveOfferTarget(tx, offer);
    const transfers: TransferInput[] = [
      {
        assetType: targetAsset.assetType,
        assetRecordId: targetAsset.assetRecordId,
        fromUserId: offer.ToUserId,
        toUserId: offer.FromUserId,
        previousStatus: targetAsset.status,
      },
    ];

    if (offer.OfferType === 'EXCHANGE' || offer.OfferType === 'BID') {
      if (!offer.OfferedUserItemIds || offer.OfferedUserItemIds.length === 0) {
        if (offer.OfferType === 'EXCHANGE') {
          throw new BadRequestException('offeredUserItemIds is required for EXCHANGE offers');
        }
        return transfers;
      }

      for (const offeredId of offer.OfferedUserItemIds) {
        const offeredAsset = await this.resolveAssetByRecordId(tx, offeredId, offer.FromUserId);

        if (!offeredAsset) {
          throw new BadRequestException(`Invalid offered asset: ${offeredId}`);
        }

        transfers.push({
          assetType: offeredAsset.assetType,
          assetRecordId: offeredAsset.assetRecordId,
          fromUserId: offer.FromUserId,
          toUserId: offer.ToUserId,
          previousStatus: offeredAsset.status,
        });
      }
    }

    return transfers;
  }

  private async resolveAssetByRecordId(
    tx: Prisma.TransactionClient,
    id: string,
    expectedOwnerId?: string,
  ): Promise<ResolvedAsset | null> {
    const userCollection = await tx.userCollection.findFirst({
      where: {
        Id: id,
        ...(expectedOwnerId ? { UserId: expectedOwnerId } : {}),
      },
      select: {
        Id: true,
        UserId: true,
        Status: true,
      },
    });

    if (userCollection) {
      return {
        assetType: 'USER_COLLECTION',
        assetRecordId: userCollection.Id,
        ownerUserId: userCollection.UserId,
        status: userCollection.Status,
      };
    }

    const userItem = await tx.userItem.findFirst({
      where: {
        Id: id,
        ...(expectedOwnerId ? { UserId: expectedOwnerId } : {}),
      },
      select: {
        Id: true,
        UserId: true,
        Status: true,
      },
    });

    if (userItem) {
      return {
        assetType: 'USER_ITEM',
        assetRecordId: userItem.Id,
        ownerUserId: userItem.UserId,
        status: userItem.Status,
      };
    }

    const userItemVersion = await tx.userItemVersion.findFirst({
      where: {
        Id: id,
        ...(expectedOwnerId ? { UserId: expectedOwnerId } : {}),
      },
      select: {
        Id: true,
        UserId: true,
        Status: true,
      },
    });

    if (userItemVersion) {
      return {
        assetType: 'USER_ITEM_VERSION',
        assetRecordId: userItemVersion.Id,
        ownerUserId: userItemVersion.UserId,
        status: userItemVersion.Status,
      };
    }

    return null;
  }

  private async lockAssetForTradingTx(
    tx: Prisma.TransactionClient,
    assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION',
    assetRecordId: string,
  ) {
    if (assetType === 'USER_COLLECTION') {
      await tx.userCollection.update({
        where: { Id: assetRecordId },
        data: {
          Status: 'Trading',
          UpdatedAt: new Date(),
        },
      });
      return;
    }

    if (assetType === 'USER_ITEM') {
      await tx.userItem.update({
        where: { Id: assetRecordId },
        data: {
          Status: 'Trading',
          UpdatedAt: new Date(),
        },
      });
      return;
    }

    await tx.userItemVersion.update({
      where: { Id: assetRecordId },
      data: {
        Status: 'Trading',
        UpdatedAt: new Date(),
      },
    });
  }

  private async restoreAssetStatusTx(
    tx: Prisma.TransactionClient,
    assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION',
    assetRecordId: string,
    previousStatus: OwnershipStatus,
  ) {
    if (assetType === 'USER_COLLECTION') {
      await tx.userCollection.update({
        where: { Id: assetRecordId },
        data: {
          Status: previousStatus,
          UpdatedAt: new Date(),
        },
      });
      return;
    }

    if (assetType === 'USER_ITEM') {
      await tx.userItem.update({
        where: { Id: assetRecordId },
        data: {
          Status: previousStatus,
          UpdatedAt: new Date(),
        },
      });
      return;
    }

    await tx.userItemVersion.update({
      where: { Id: assetRecordId },
      data: {
        Status: previousStatus,
        UpdatedAt: new Date(),
      },
    });
  }

  private async executeTransferTx(
    tx: Prisma.TransactionClient,
    transaction: { Id: string; Type: 'PURCHASE' | 'EXCHANGE' | 'BID' | 'GIFT' },
    transfer: {
      AssetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
      AssetRecordId: string;
      FromUserId: string;
      ToUserId: string;
    },
  ) {
    const acquisitionType = transaction.Type === 'PURCHASE' ? 'Purchase' : 'Trade';

    const assertTransferApplied = (count: number, assetType: string, assetRecordId: string) => {
      if (count !== 1) {
        throw new ConflictException(
          `Trading transfer drift detected for ${assetType}:${assetRecordId}. Expected exactly one row to move, got ${count}.`,
        );
      }
    };

    if (transfer.AssetType === 'USER_COLLECTION') {
      const updateResult = await tx.userCollection.updateMany({
        where: {
          Id: transfer.AssetRecordId,
          UserId: transfer.FromUserId,
        },
        data: {
          UserId: transfer.ToUserId,
          Status: 'New',
          AcquisitionType: acquisitionType,
          SourceTransactionId: transaction.Id,
          UpdatedAt: new Date(),
        },
      });
      assertTransferApplied(updateResult.count, transfer.AssetType, transfer.AssetRecordId);

      await tx.userCollection.deleteMany({
        where: {
          UserId: transfer.ToUserId,
          CollectionId: (
            await tx.userCollection.findUnique({
              where: { Id: transfer.AssetRecordId },
              select: { CollectionId: true },
            })
          )?.CollectionId,
          Status: 'Pending',
          SourceTransactionId: transaction.Id,
          Id: { not: transfer.AssetRecordId },
        },
      });
      return;
    }

    if (transfer.AssetType === 'USER_ITEM') {
      const movedItem = await tx.userItem.findUnique({
        where: { Id: transfer.AssetRecordId },
        select: {
          ItemId: true,
          item: {
            select: {
              collectionId: true,
            },
          },
        },
      });

      const recipientUserCollectionId = movedItem?.item?.collectionId
        ? await this.resolveRecipientCollectionForTemplateTx(
            tx,
            transfer.ToUserId,
            movedItem.item.collectionId,
          )
        : null;

      const updateResult = await tx.userItem.updateMany({
        where: {
          Id: transfer.AssetRecordId,
          UserId: transfer.FromUserId,
        },
        data: {
          UserId: transfer.ToUserId,
          UserCollectionId: recipientUserCollectionId,
          Status: 'New',
          AcquisitionType: acquisitionType,
          SourceTransactionId: transaction.Id,
          UpdatedAt: new Date(),
        },
      });
      assertTransferApplied(updateResult.count, transfer.AssetType, transfer.AssetRecordId);

      await tx.userItem.deleteMany({
        where: {
          UserId: transfer.ToUserId,
          ItemId: (
            await tx.userItem.findUnique({
              where: { Id: transfer.AssetRecordId },
              select: { ItemId: true },
            })
          )?.ItemId,
          Status: 'Pending',
          SourceTransactionId: transaction.Id,
          Id: { not: transfer.AssetRecordId },
        },
      });
      return;
    }

    const updateResult = await tx.userItemVersion.updateMany({
      where: {
        Id: transfer.AssetRecordId,
        UserId: transfer.FromUserId,
      },
      data: {
        UserId: transfer.ToUserId,
        Status: 'New',
        AcquisitionType: acquisitionType,
        SourceTransactionId: transaction.Id,
        UpdatedAt: new Date(),
      },
    });
    assertTransferApplied(updateResult.count, transfer.AssetType, transfer.AssetRecordId);

    await tx.userItemVersion.deleteMany({
      where: {
        UserId: transfer.ToUserId,
        ItemVersionId: (
          await tx.userItemVersion.findUnique({
            where: { Id: transfer.AssetRecordId },
            select: { ItemVersionId: true },
          })
        )?.ItemVersionId,
        Status: 'Pending',
        SourceTransactionId: transaction.Id,
        Id: { not: transfer.AssetRecordId },
      },
    });
  }

  private async createPendingReceivingPlaceholdersTx(
    tx: Prisma.TransactionClient,
    transaction: { Id: string; Type: 'PURCHASE' | 'EXCHANGE' | 'BID' | 'GIFT' },
    transfers: TransferInput[],
  ) {
    const acquisitionType = transaction.Type === 'PURCHASE' ? 'Purchase' : 'Trade';

    for (const transfer of transfers) {
      if (transfer.assetType === 'USER_COLLECTION') {
        const source = await tx.userCollection.findUnique({
          where: { Id: transfer.assetRecordId },
          select: {
            CollectionId: true,
            Condition: true,
            Currency: true,
            CurrentEstimatedValue: true,
            PricePaid: true,
            Location: true,
            StorageReference: true,
            Nickname: true,
            Notes: true,
            SpecialCharacteristics: true,
          },
        });
        if (!source) continue;

        const exists = await tx.userCollection.findFirst({
          where: {
            UserId: transfer.toUserId,
            CollectionId: source.CollectionId,
            Status: 'Pending',
            SourceTransactionId: transaction.Id,
          },
          select: { Id: true },
        });
        if (exists) continue;

        await tx.userCollection.create({
          data: {
            UserId: transfer.toUserId,
            CollectionId: source.CollectionId,
            Status: 'Pending',
            AcquisitionType: acquisitionType,
            Condition: source.Condition,
            Currency: source.Currency || 'USD',
            CurrentEstimatedValue: source.CurrentEstimatedValue,
            PricePaid: source.PricePaid,
            Location: source.Location,
            StorageReference: source.StorageReference,
            Nickname: source.Nickname,
            Notes: source.Notes,
            SpecialCharacteristics: source.SpecialCharacteristics,
            SourceTransactionId: transaction.Id,
            CreatedBy: transfer.toUserId,
          },
        });
        continue;
      }

      if (transfer.assetType === 'USER_ITEM') {
        const source = await tx.userItem.findUnique({
          where: { Id: transfer.assetRecordId },
          select: {
            ItemId: true,
            item: {
              select: {
                collectionId: true,
              },
            },
            Condition: true,
            Currency: true,
            CurrentEstimatedValue: true,
            PricePaid: true,
            Location: true,
            StorageReference: true,
            Nickname: true,
            Notes: true,
            SpecialCharacteristics: true,
          },
        });
        if (!source) continue;

        const exists = await tx.userItem.findFirst({
          where: {
            UserId: transfer.toUserId,
            ItemId: source.ItemId,
            Status: 'Pending',
            SourceTransactionId: transaction.Id,
          },
          select: { Id: true },
        });
        if (exists) continue;

        const recipientUserCollectionId = source?.item?.collectionId
          ? await this.resolveRecipientCollectionForTemplateTx(
              tx,
              transfer.toUserId,
              source.item.collectionId,
            )
          : null;

        await tx.userItem.create({
          data: {
            UserId: transfer.toUserId,
            ItemId: source.ItemId,
            UserCollectionId: recipientUserCollectionId,
            Status: 'Pending',
            AcquisitionType: acquisitionType,
            Condition: source.Condition,
            Currency: source.Currency || 'USD',
            CurrentEstimatedValue: source.CurrentEstimatedValue,
            PricePaid: source.PricePaid,
            Location: source.Location,
            StorageReference: source.StorageReference,
            Nickname: source.Nickname,
            Notes: source.Notes,
            SpecialCharacteristics: source.SpecialCharacteristics,
            SourceTransactionId: transaction.Id,
            CreatedBy: transfer.toUserId,
          },
        });
        continue;
      }

      const source = await tx.userItemVersion.findUnique({
        where: { Id: transfer.assetRecordId },
        select: {
          ItemVersionId: true,
          Condition: true,
          Currency: true,
          CurrentEstimatedValue: true,
          PricePaid: true,
          Location: true,
          StorageReference: true,
          Nickname: true,
          Notes: true,
          SpecialCharacteristics: true,
        },
      });
      if (!source) continue;

      const exists = await tx.userItemVersion.findFirst({
        where: {
          UserId: transfer.toUserId,
          ItemVersionId: source.ItemVersionId,
          Status: 'Pending',
          SourceTransactionId: transaction.Id,
        },
        select: { Id: true },
      });
      if (exists) continue;

      await tx.userItemVersion.create({
        data: {
          UserId: transfer.toUserId,
          ItemVersionId: source.ItemVersionId,
          Status: 'Pending',
          AcquisitionType: acquisitionType,
          Condition: source.Condition,
          Currency: source.Currency || 'USD',
          CurrentEstimatedValue: source.CurrentEstimatedValue,
          PricePaid: source.PricePaid,
          Location: source.Location,
          StorageReference: source.StorageReference,
          Nickname: source.Nickname,
          Notes: source.Notes,
          SpecialCharacteristics: source.SpecialCharacteristics,
          SourceTransactionId: transaction.Id,
          CreatedBy: transfer.toUserId,
        },
      });
    }
  }

  private async resolveRecipientCollectionForTemplateTx(
    tx: Prisma.TransactionClient,
    recipientUserId: string,
    templateCollectionId: string,
  ): Promise<string | null> {
    const recipientCollections = await tx.userCollection.findMany({
      where: {
        UserId: recipientUserId,
        CollectionId: templateCollectionId,
        Status: { not: 'Pending' },
      },
      select: {
        Id: true,
      },
      take: 2,
      orderBy: {
        CreatedAt: 'desc',
      },
    });

    if (recipientCollections.length === 1) {
      return recipientCollections[0].Id;
    }

    return null;
  }
}
