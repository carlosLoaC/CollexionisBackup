/**
 * API Cliente para Trading Service
 */
import { getApiBase, httpClient } from './client';
import type {
  CreateTradingOfferInput,
  PublicMeetingPlace,
  RespondTradingOfferInput,
  TradingDispute,
  TradingTransaction,
  TradingTransfer,
  TransactionGuideStepKey,
  TransactionGuideThread,
  WishlistEntry,
  WishlistTargetType,
} from '../contracts/trading.contracts';
import type {
  MarketplaceItem,
  MarketplaceResponse,
  MarketplaceStats,
  TradingAssetDetailModel,
  PublicMeetingPlaceModel,
  TradingDisputeModel,
  TradingOfferModel,
  TradingTransactionModel,
  TradingTransferModel,
  TransactionGuideMessageModel,
  TransactionGuideThreadModel,
  WishlistEntryModel,
} from '../models/trading.models';

const base = () => getApiBase('trading');

type TradingLooseRecord = Record<string, unknown>;
type TradingApiRecord = Record<string, unknown>;
type TradingApiList = TradingApiRecord[];
type TradingApiActionResponse = { success?: boolean; [key: string]: unknown };

const firstDefined = <T>(...values: Array<T | null | undefined>): T | undefined => {
  for (const value of values) {
    if (value !== undefined && value !== null) return value;
  }
  return undefined;
};

const toStringOrUndefined = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
};

const toNullableString = (value: unknown): string | null | undefined => {
  if (value === null) return null;
  return toStringOrUndefined(value);
};

const toBoolean = (value: unknown, fallback = false): boolean => {
  if (typeof value === 'boolean') return value;
  return fallback;
};

const toNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  return undefined;
};

const toUnknownRecordOrNull = (value: unknown): Record<string, unknown> | null | undefined => {
  if (value === null || value === undefined) return value;
  if (value && typeof value === 'object') return value as Record<string, unknown>;
  return undefined;
};

const asRecord = (value: unknown): TradingLooseRecord => (value && typeof value === 'object' ? (value as TradingLooseRecord) : {});

const asArray = <T = unknown>(raw: unknown): T[] => {
  if (Array.isArray(raw)) return raw as T[];
  if (raw && typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    if (Array.isArray(record.data)) return record.data as T[];
    if (Array.isArray(record.items)) return record.items as T[];
  }
  return [];
};

const normalizeMarketplaceResponse = (raw: unknown): MarketplaceResponse => {
  const record = asRecord(raw);
  const items = asArray<MarketplaceItem>(record.Items ?? record.items);
  const totalRaw = record.Total ?? record.total;
  const total = typeof totalRaw === 'number' ? totalRaw : Number(totalRaw) || items.length;
  const statsRaw = record.Stats ?? record.stats;
  const stats = statsRaw && typeof statsRaw === 'object' ? (statsRaw as MarketplaceStats) : undefined;
  return stats ? { items, total, stats } : { items, total };
};

const toTradingAssetDetail = (raw: unknown): TradingAssetDetailModel | null => {
  if (!raw || typeof raw !== 'object') return null;

  const data = raw as TradingLooseRecord;
  const type = toStringOrUndefined(firstDefined(data.type, data.Type)) as TradingAssetDetailModel['type'] | undefined;
  const recordId = toStringOrUndefined(firstDefined(data.recordId, data.RecordId));
  const name = toStringOrUndefined(firstDefined(data.name, data.Name));

  if (!type || !recordId || !name) return null;

  return {
    type,
    recordId,
    name,
    imageUrl: toStringOrUndefined(firstDefined(data.imageUrl, data.ImageUrl)),
    tagName: toStringOrUndefined(firstDefined(data.tagName, data.TagName, data.collectionTagName, data.CollectionTagName)),
    collectionName: toStringOrUndefined(firstDefined(data.collectionName, data.CollectionName)),
    itemNumber: toStringOrUndefined(firstDefined(data.itemNumber, data.ItemNumber, data.number, data.Number)),
    rarity: toStringOrUndefined(firstDefined(data.rarity, data.Rarity)),
    condition: toStringOrUndefined(firstDefined(data.condition, data.Condition)),
    estimatedValue: toNumber(firstDefined(data.estimatedValue, data.EstimatedValue)),
    currency: toStringOrUndefined(firstDefined(data.currency, data.Currency)),
    completionPercentage: toNumber(firstDefined(data.completionPercentage, data.CompletionPercentage, data.completion, data.Completion)),
  };
};

const mapTradingOfferToModel = (raw: unknown): TradingOfferModel => {
  const data = asRecord(raw);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    status: String(firstDefined(data.status, data.Status, 'PENDING') || 'PENDING'),
    fromUserId: toStringOrUndefined(firstDefined(data.fromUserId, data.FromUserId)),
    toUserId: toStringOrUndefined(firstDefined(data.toUserId, data.ToUserId)),
    userCollectionId: toStringOrUndefined(firstDefined(data.userCollectionId, data.UserCollectionId)),
    userItemId: toStringOrUndefined(firstDefined(data.userItemId, data.UserItemId)),
    targetUserId: toStringOrUndefined(firstDefined(data.targetUserId, data.TargetUserId)),
    counterpartyUserId: toStringOrUndefined(firstDefined(data.counterpartyUserId, data.CounterpartyUserId)),
    userId: toStringOrUndefined(firstDefined(data.userId, data.UserId)),
    createdAt: toStringOrUndefined(firstDefined(data.createdAt, data.CreatedAt)),
    updatedAt: toStringOrUndefined(firstDefined(data.updatedAt, data.UpdatedAt)),
    message: toStringOrUndefined(firstDefined(data.message, data.Message)),
    responseMessage: toStringOrUndefined(firstDefined(data.responseMessage, data.ResponseMessage)),
    offerType: toStringOrUndefined(firstDefined(data.offerType, data.OfferType, data.type, data.Type)),
    currency: toStringOrUndefined(firstDefined(data.currency, data.Currency)),
    offeredAmount: toNumber(firstDefined(data.offeredAmount, data.OfferedAmount)),
    totalOfferedValue: toNumber(firstDefined(data.totalOfferedValue, data.TotalOfferedValue)),
    offeredUserItemIds: Array.isArray(firstDefined(data.offeredUserItemIds, data.OfferedUserItemIds))
      ? asArray(firstDefined(data.offeredUserItemIds, data.OfferedUserItemIds))
          .map((entry) => String(entry || '').trim())
          .filter(Boolean)
      : undefined,
    offeredDetails: Array.isArray(firstDefined(data.offeredDetails, data.OfferedDetails))
      ? asArray(firstDefined(data.offeredDetails, data.OfferedDetails))
          .map((entry) => toTradingAssetDetail(entry))
          .filter((entry): entry is TradingAssetDetailModel => Boolean(entry))
      : undefined,
    targetDetail: toTradingAssetDetail(firstDefined(data.targetDetail, data.TargetDetail)) || undefined,
    raw,
  };
};

const mapTradingTransferToModel = (contract: TradingTransfer | unknown): TradingTransferModel => {
  const data = asRecord(contract);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    transactionId: String(firstDefined(data.transactionId, data.TransactionId, '') || ''),
    assetType: String(firstDefined(data.assetType, data.AssetType, 'USER_ITEM')) as TradingTransferModel['assetType'],
    assetRecordId: String(firstDefined(data.assetRecordId, data.AssetRecordId, '') || ''),
    fromUserId: String(firstDefined(data.fromUserId, data.FromUserId, '') || ''),
    toUserId: String(firstDefined(data.toUserId, data.ToUserId, '') || ''),
    previousStatus: String(firstDefined(data.previousStatus, data.PreviousStatus, '') || ''),
    status: String(firstDefined(data.status, data.Status, 'PENDING_CONFIRMATION')) as TradingTransferModel['status'],
    ownerConfirmedAt: toNullableString(firstDefined(data.ownerConfirmedAt, data.OwnerConfirmedAt)),
    recipientConfirmedAt: toNullableString(firstDefined(data.recipientConfirmedAt, data.RecipientConfirmedAt)),
    completedAt: toNullableString(firstDefined(data.completedAt, data.CompletedAt)),
    createdAt: String(firstDefined(data.createdAt, data.CreatedAt, '') || ''),
    updatedAt: String(firstDefined(data.updatedAt, data.UpdatedAt, '') || ''),
    assetDetail: toTradingAssetDetail(firstDefined(data.assetDetail, data.AssetDetail)),
    offerTargetDetail: toTradingAssetDetail(firstDefined(data.offerTargetDetail, data.OfferTargetDetail)),
    offeredDetails: asArray(firstDefined(data.offeredDetails, data.OfferedDetails))
      .map((entry) => toTradingAssetDetail(entry))
      .filter((entry): entry is TradingAssetDetailModel => Boolean(entry)),
    raw: contract,
  };
};

const mapTradingDisputeToModel = (contract: TradingDispute | unknown, includeTransaction = true): TradingDisputeModel => {
  const data = asRecord(contract);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    transactionId: String(firstDefined(data.transactionId, data.TransactionId, '') || ''),
    openedByUserId: String(firstDefined(data.openedByUserId, data.OpenedByUserId, '') || ''),
    status: String(firstDefined(data.status, data.Status, 'OPEN')) as TradingDisputeModel['status'],
    reason: String(firstDefined(data.reason, data.Reason, '') || ''),
    resolutionAction: firstDefined(data.resolutionAction, data.ResolutionAction) as TradingDisputeModel['resolutionAction'],
    resolutionNotes: toNullableString(firstDefined(data.resolutionNotes, data.ResolutionNotes)),
    resolvedByUserId: toNullableString(firstDefined(data.resolvedByUserId, data.ResolvedByUserId)),
    resolvedAt: toNullableString(firstDefined(data.resolvedAt, data.ResolvedAt)),
    createdAt: String(firstDefined(data.createdAt, data.CreatedAt, '') || ''),
    updatedAt: String(firstDefined(data.updatedAt, data.UpdatedAt, '') || ''),
    transaction: includeTransaction && data.transaction ? mapTradingTransactionToModel(data.transaction) : undefined,
    raw: contract,
  };
};

const mapTradingTransactionToModel = (contract: TradingTransaction | unknown): TradingTransactionModel => {
  const data = asRecord(contract);
  const offer = asRecord(data.offer);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    offerId: String(firstDefined(data.offerId, data.OfferId, '') || ''),
    type: String(firstDefined(data.type, data.Type, 'EXCHANGE')) as TradingTransactionModel['type'],
    status: String(firstDefined(data.status, data.Status, 'PENDING_CONFIRMATION')) as TradingTransactionModel['status'],
    initiatorUserId: String(firstDefined(data.initiatorUserId, data.InitiatorUserId, '') || ''),
    counterpartyUserId: String(firstDefined(data.counterpartyUserId, data.CounterpartyUserId, '') || ''),
    initiatorConfirmedAt: toNullableString(firstDefined(data.initiatorConfirmedAt, data.InitiatorConfirmedAt)),
    counterpartyConfirmedAt: toNullableString(firstDefined(data.counterpartyConfirmedAt, data.CounterpartyConfirmedAt)),
    autoAccepted: toBoolean(firstDefined(data.autoAccepted, data.AutoAccepted), false),
    createdAt: String(firstDefined(data.createdAt, data.CreatedAt, '') || ''),
    updatedAt: String(firstDefined(data.updatedAt, data.UpdatedAt, '') || ''),
    completedAt: toNullableString(firstDefined(data.completedAt, data.CompletedAt)),
    transfers: asArray<TradingTransfer>(data.transfers).map((entry) => mapTradingTransferToModel(entry)),
    disputes: asArray<TradingDispute>(data.disputes).map((entry) => mapTradingDisputeToModel(entry, false)),
    offerAmount: toNumber(firstDefined(offer.offeredAmount, offer.OfferedAmount)),
    offerCurrency: toStringOrUndefined(firstDefined(offer.currency, offer.Currency)),
    offerType: toStringOrUndefined(firstDefined(offer.offerType, offer.OfferType)),
    viewerPerspective: toStringOrUndefined(firstDefined(data.viewerPerspective, data.ViewerPerspective)),
    offerTargetDetail: toTradingAssetDetail(firstDefined(data.offerTargetDetail, data.OfferTargetDetail)),
    offeredDetails: asArray(firstDefined(data.offeredDetails, data.OfferedDetails))
      .map((entry) => toTradingAssetDetail(entry))
      .filter((entry): entry is TradingAssetDetailModel => Boolean(entry)),
    initiatorActor: firstDefined(data.initiatorActor, data.InitiatorActor),
    counterpartyActor: firstDefined(data.counterpartyActor, data.CounterpartyActor),
    initiatorDisplayName: toStringOrUndefined(firstDefined(data.initiatorDisplayName, data.InitiatorDisplayName)),
    counterpartyDisplayName: toStringOrUndefined(firstDefined(data.counterpartyDisplayName, data.CounterpartyDisplayName)),
    raw: contract,
  };
};

const mapTradingWishlistToModel = (contract: WishlistEntry | unknown): WishlistEntryModel => {
  const data = asRecord(contract);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    actorId: toStringOrUndefined(firstDefined(data.actorId, data.ActorId)),
    targetType: String(firstDefined(data.targetType, data.TargetType, 'ITEM')).toUpperCase() as WishlistEntryModel['targetType'],
    targetId: String(firstDefined(data.targetId, data.TargetId, '') || ''),
    advisorConsumptionLedgerId: toNullableString(
      firstDefined(data.advisorConsumptionLedgerId, data.AdvisorConsumptionLedgerId),
    ),
    agentConsumptionLedgerId: toNullableString(
      firstDefined(data.agentConsumptionLedgerId, data.AgentConsumptionLedgerId),
    ),
    notes: toNullableString(firstDefined(data.notes, data.Notes)),
    trackerEnabled: toBoolean(firstDefined(data.trackerEnabled, data.TrackerEnabled), false),
    trackerLastRunAt: toNullableString(firstDefined(data.trackerLastRunAt, data.TrackerLastRunAt)),
    addedAt: toStringOrUndefined(firstDefined(data.addedAt, data.AddedAt)),
    raw: contract,
  };
};

const mapGuideMessageToModel = (contract: unknown): TransactionGuideMessageModel => {
  const data = asRecord(contract);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    stepKey: String(firstDefined(data.stepKey, data.StepKey, 'DELIVERY_MODE')) as TransactionGuideMessageModel['stepKey'],
    kind: String(firstDefined(data.kind, data.Kind, 'SYSTEM_PROMPT')) as TransactionGuideMessageModel['kind'],
    promptKey: toNullableString(firstDefined(data.promptKey, data.PromptKey)),
    selectedValue: toNullableString(firstDefined(data.selectedValue, data.SelectedValue)),
    payload: toUnknownRecordOrNull(firstDefined(data.payload, data.Payload)),
    actorId: toNullableString(firstDefined(data.actorId, data.ActorId)),
    createdAt: String(firstDefined(data.createdAt, data.CreatedAt, '') || ''),
    raw: contract,
  };
};

const mapGuideThreadToModel = (contract: TransactionGuideThread | unknown): TransactionGuideThreadModel => {
  const data = asRecord(contract);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    transactionId: String(firstDefined(data.transactionId, data.TransactionId, '') || ''),
    currentStep: String(firstDefined(data.currentStep, data.CurrentStep, 'DELIVERY_MODE')) as TransactionGuideThreadModel['currentStep'],
    deliveryMode: firstDefined(data.deliveryMode, data.DeliveryMode) as TransactionGuideThreadModel['deliveryMode'],
    meetingZone: toNullableString(firstDefined(data.meetingZone, data.MeetingZone)),
    meetingPlaceId: toNullableString(firstDefined(data.meetingPlaceId, data.MeetingPlaceId)),
    meetingPlaceText: toNullableString(firstDefined(data.meetingPlaceText, data.MeetingPlaceText)),
    meetingDate: toNullableString(firstDefined(data.meetingDate, data.MeetingDate)),
    meetingTimeSlot: toNullableString(firstDefined(data.meetingTimeSlot, data.MeetingTimeSlot)),
    lastEvent: toNullableString(firstDefined(data.lastEvent, data.LastEvent)),
    fineApplied: toBoolean(firstDefined(data.fineApplied, data.FineApplied), false),
    status: firstDefined(data.status, data.Status) as TransactionGuideThreadModel['status'],
    messages: asArray(data.messages).map((entry) => mapGuideMessageToModel(entry)),
    raw: contract,
  };
};

const mapMeetingPlaceToModel = (contract: PublicMeetingPlace | unknown): PublicMeetingPlaceModel => {
  const data = asRecord(contract);
  return {
    id: String(firstDefined(data.id, data.Id, '') || ''),
    name: String(firstDefined(data.name, data.Name, '') || ''),
    address: toNullableString(firstDefined(data.address, data.Address)),
    city: toNullableString(firstDefined(data.city, data.City)),
    zone: toNullableString(firstDefined(data.zone, data.Zone)),
    isSponsored: toBoolean(firstDefined(data.isSponsored, data.IsSponsored), false),
    raw: contract,
  };
};

const parseTradingOffers = (raw: unknown): TradingOfferModel[] => asArray(raw).map((entry) => mapTradingOfferToModel(entry));
const parseTradingTransactions = (raw: unknown): TradingTransactionModel[] => asArray(raw).map((entry) => mapTradingTransactionToModel(entry));
const parseTradingTransfers = (raw: unknown): TradingTransferModel[] => asArray(raw).map((entry) => mapTradingTransferToModel(entry));
const parseTradingDisputes = (raw: unknown): TradingDisputeModel[] => asArray(raw).map((entry) => mapTradingDisputeToModel(entry));
const parseTradingWishlist = (raw: unknown): WishlistEntryModel[] => asArray(raw).map((entry) => mapTradingWishlistToModel(entry));
const parseGuideThreadOrNull = (raw: unknown): TransactionGuideThreadModel | null => {
  if (!raw || typeof raw !== 'object') return null;
  return mapGuideThreadToModel(raw);
};
const parseMeetingPlaces = (raw: unknown): PublicMeetingPlaceModel[] => asArray(raw).map((entry) => mapMeetingPlaceToModel(entry));

export const tradingApi = {
  /**
   * Obtener ofertas del usuario
   * @param userId - Optional. If not provided, uses x-actor-id header from auth context
   */
  async getMyOffers(userId?: string, page = 1, limit = 24): Promise<TradingApiRecord> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    void userId;
    return httpClient.get(`${base()}/offers/my-offers?${params.toString()}`);
  },

  async getMyOffersModel(userId?: string, page = 1, limit = 24): Promise<TradingOfferModel[]> {
    const raw = await this.getMyOffers(userId, page, limit);
    return parseTradingOffers(raw);
  },

  /**
   * Obtener ofertas recibidas por el usuario (dueño de listings)
   * @param userId - Optional. If not provided, uses x-actor-id header from auth context
   */
  async getOffersReceived(userId?: string, status?: string): Promise<TradingApiRecord> {
    const params = new URLSearchParams();
    void userId;
    if (status) params.set('status', status);
    return httpClient.get(`${base()}/offers/received?${params.toString()}`);
  },

  async getOffersReceivedModel(userId?: string, status?: string): Promise<TradingOfferModel[]> {
    const raw = await this.getOffersReceived(userId, status);
    return parseTradingOffers(raw);
  },

  /**
   * Crear una oferta
   */
  async createOffer(data: CreateTradingOfferInput): Promise<TradingOfferModel> {
    const raw = await httpClient.post(`${base()}/offers`, data);
    return mapTradingOfferToModel(raw);
  },

  /**
   * Responder a una oferta
   * @param userId - Optional. If not provided, uses x-actor-id header from auth context
   */
  async respondToOffer(offerId: string, input: RespondTradingOfferInput): Promise<TradingOfferModel> {
    if (!offerId) {
      throw new Error('offerId is required for respondToOffer');
    }
    if (!['ACCEPTED', 'REJECTED'].includes(input.status)) {
      throw new Error(`Invalid status: ${input.status}. Must be ACCEPTED or REJECTED`);
    }

    const url = `${base()}/offers/${offerId}/respond`;
    const raw = await httpClient.patch(url, input);
    return mapTradingOfferToModel(raw);
  },

  async cancelOffer(offerId: string, userId?: string): Promise<TradingApiActionResponse> {
    void userId;
    return httpClient.delete(`${base()}/offers/${offerId}`);
  },

  /**
   * @param userId - Optional. If not provided, uses x-actor-id header from auth context
   */
  async getMyTransactions(
    userId?: string,
    status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ): Promise<{ data: TradingTransaction[] }> {
    const params = new URLSearchParams();
    void userId;
    if (status) params.set('status', status);
    return httpClient.get(`${base()}/transactions/my?${params.toString()}`);
  },

  async getMyTransactionsModel(
    userId?: string,
    status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ): Promise<TradingTransactionModel[]> {
    const raw = await this.getMyTransactions(userId, status);
    return parseTradingTransactions(raw);
  },

  async getAdminTransactions(
    status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ): Promise<{ data: TradingTransaction[] }> {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return httpClient.get(`${base()}/transactions/admin/all${suffix}`);
  },

  async getAdminTransactionsModel(
    status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ): Promise<TradingTransactionModel[]> {
    const raw = await this.getAdminTransactions(status);
    return parseTradingTransactions(raw);
  },

  async getTransactionById(transactionId: string, userId?: string): Promise<TradingTransaction> {
    void userId;
    return httpClient.get(`${base()}/transactions/${transactionId}`);
  },

  async getTransactionByIdModel(transactionId: string, userId?: string): Promise<TradingTransactionModel> {
    const raw = await this.getTransactionById(transactionId, userId);
    return mapTradingTransactionToModel(raw);
  },

  async confirmTransaction(transactionId: string, userId?: string): Promise<TradingTransaction> {
    void userId;
    return httpClient.patch(`${base()}/transactions/${transactionId}/confirm`, {});
  },

  async confirmTransfer(transactionId: string, transferId: string, userId?: string): Promise<TradingTransaction> {
    void transferId;
    return this.confirmTransaction(transactionId, userId);
  },

  async getTransactionGuide(transactionId: string): Promise<TransactionGuideThread> {
    return httpClient.get(`${base()}/transactions/${transactionId}/guide`);
  },

  async getTransactionGuideModel(transactionId: string): Promise<TransactionGuideThreadModel> {
    const raw = await this.getTransactionGuide(transactionId);
    const model = parseGuideThreadOrNull(raw);
    if (!model) throw new Error(`Transaction guide ${transactionId} failed normalization`);
    return model;
  },

  async answerTransactionGuide(
    transactionId: string,
    payload: {
      stepKey: TransactionGuideStepKey;
      value: string;
      payload?: Record<string, unknown>;
    },
  ): Promise<TransactionGuideThread> {
    return httpClient.post(`${base()}/transactions/${transactionId}/guide/answer`, payload);
  },

  async answerTransactionGuideModel(
    transactionId: string,
    payload: {
      stepKey: TransactionGuideStepKey;
      value: string;
      payload?: Record<string, unknown>;
    },
  ): Promise<TransactionGuideThreadModel> {
    const raw = await this.answerTransactionGuide(transactionId, payload);
    const model = parseGuideThreadOrNull(raw);
    if (!model) throw new Error(`Transaction guide answer ${transactionId} failed normalization`);
    return model;
  },

  async listGuideMeetingPlaces(city?: string, zone?: string): Promise<{ data: PublicMeetingPlace[] }> {
    const params = new URLSearchParams();
    if (city) params.set('city', city);
    if (zone) params.set('zone', zone);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return httpClient.get(`${base()}/transactions/guide/meeting-places/list${suffix}`);
  },

  async listGuideMeetingPlacesModel(city?: string, zone?: string): Promise<PublicMeetingPlaceModel[]> {
    const raw = await this.listGuideMeetingPlaces(city, zone);
    return parseMeetingPlaces(raw);
  },

  async cancelTransaction(transactionId: string, userId: string | undefined, reason: string): Promise<TradingTransaction> {
    void userId;
    return httpClient.post(`${base()}/transactions/${transactionId}/cancel`, { reason });
  },

  /**
   * @param userId - Optional. If not provided, uses x-actor-id header from auth context
   */
  async getMyTransfers(
    userId?: string,
    status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ): Promise<{ data: TradingTransfer[] }> {
    const params = new URLSearchParams();
    void userId;
    if (status) params.set('status', status);
    return httpClient.get(`${base()}/transactions/transfers/my?${params.toString()}`);
  },

  async getMyTransfersModel(
    userId?: string,
    status?: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED',
  ): Promise<TradingTransferModel[]> {
    const raw = await this.getMyTransfers(userId, status);
    return parseTradingTransfers(raw);
  },

  async openDispute(transactionId: string, userId: string | undefined, reason: string): Promise<TradingDispute> {
    void userId;
    return httpClient.post(`${base()}/transactions/${transactionId}/disputes`, { reason });
  },

  async resolveDispute(
    disputeId: string,
    userId: string | undefined,
    action: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT',
    notes?: string,
  ): Promise<TradingTransaction> {
    void userId;
    return httpClient.patch(`${base()}/transactions/disputes/${disputeId}/resolve`, { action, notes });
  },

  /**
   * @param userId - Optional. If not provided, uses x-actor-id header from auth context
   */
  async getMyDisputes(
    userId?: string,
    status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED',
  ): Promise<{ data: TradingDispute[] }> {
    const params = new URLSearchParams();
    void userId;
    if (status) params.set('status', status);
    return httpClient.get(`${base()}/transactions/disputes/my?${params.toString()}`);
  },

  async getMyDisputesModel(
    userId?: string,
    status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED',
  ): Promise<TradingDisputeModel[]> {
    const raw = await this.getMyDisputes(userId, status);
    return parseTradingDisputes(raw);
  },

  async getAdminDisputes(
    status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED',
  ): Promise<{ data: TradingDispute[] }> {
    const params = new URLSearchParams();
    if (status) params.set('status', status);
    const suffix = params.toString() ? `?${params.toString()}` : '';
    return httpClient.get(`${base()}/transactions/admin/disputes${suffix}`);
  },

  async getAdminDisputesModel(
    status?: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED',
  ): Promise<TradingDisputeModel[]> {
    const raw = await this.getAdminDisputes(status);
    return parseTradingDisputes(raw);
  },

  async resolveDisputeAsSystem(
    disputeId: string,
    actorId: string,
    action: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT',
    notes?: string,
  ): Promise<TradingTransaction> {
    const params = new URLSearchParams({ actorId });
    return httpClient.patch(
      `${base()}/transactions/admin/disputes/${disputeId}/resolve?${params.toString()}`,
      { action, notes },
    );
  },

  /**
   * Obtener items del marketplace (ForSale, ForTrade, ForAuction)
   * Sin filtros de matching - solo lista general
   * Note: Actor identity is automatically injected via x-actor-id header from auth context
   */
  async getMarketplace(options?: {
    userId?: string;
    status?: ('ForSale' | 'ForTrade' | 'ForAuction' | 'Trading')[];
    scope?: 'public' | 'mine';
    limit?: number;
    offset?: number;
  }): Promise<MarketplaceResponse> {
    const params = new URLSearchParams();
    if (options?.status) {
      options.status.forEach((s) => params.append('status', s));
    }
    if (options?.scope) {
      params.set('scope', options.scope);
    }
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.offset) params.set('offset', String(options.offset));
    // userId header is now automatically injected as x-actor-id by httpClient
    if (options?.userId) {
      // Legacy support: if userId is explicitly provided, we could pass it
      // but it's now superceded by x-actor-id header injection
    }

    return httpClient.get(`${base()}/match/trading?${params.toString()}`).then(normalizeMarketplaceResponse);
  },

  /**
   * Obtener recomendaciones personalizadas con matching inteligente
   * Incluye flags needsItem y mutualMatch basados en inventario del usuario
   * Items ordenados por: mutualMatch > needsItem > fecha
   * Note: Actor identity is automatically injected via x-actor-id header from auth context
   */
  async getRecommendations(options?: {
    userId?: string;
    limit?: number;
    offset?: number;
    onlyMatches?: boolean;
  }): Promise<MarketplaceResponse> {
    const params = new URLSearchParams();
    if (options?.limit) params.set('limit', String(options.limit));
    if (options?.offset) params.set('offset', String(options.offset));
    if (options?.onlyMatches) params.set('onlyMatches', 'true');
    // userId header is now automatically injected as x-actor-id by httpClient
    if (options?.userId) {
      // Legacy support: if userId is explicitly provided, we could pass it
      // but it's now superceded by x-actor-id header injection
    }

    return httpClient.get(`${base()}/match/recommendations?${params.toString()}`).then(normalizeMarketplaceResponse);
  },

  /**
   * Obtener estadísticas del marketplace
   */
  async getMarketplaceStats(): Promise<MarketplaceStats> {
    return httpClient.get(`${base()}/match/stats`);
  },

  /**
   * Obtener salud del servicio (útil para diagnósticos)
   */
  async health(): Promise<TradingApiRecord> {
    const b = base();
    // Direct services typically expose /health at service root; BFF forwards /health via /api/trading/health.
    if (b.startsWith('/')) return httpClient.get(`${b}/health`);
    return httpClient.get(`${b.replace(/\/api$/, '')}/health`);
  },

  // ===========================
  // WISHLIST ENDPOINTS
  // ===========================

  async getMyWishlist(userId: string): Promise<TradingApiList> {
    void userId;
    return httpClient.get(`${base()}/wishlist`);
  },

  async getMyWishlistEntries(userId: string): Promise<WishlistEntryModel[]> {
    const raw = await this.getMyWishlist(userId);
    return parseTradingWishlist(raw);
  },

  async getMyWishlistQuota(userId: string): Promise<TradingApiRecord> {
    void userId;
    return httpClient.get(`${base()}/wishlist/quota`);
  },

  async checkWishlistTarget(
    userId: string,
    targetType: WishlistTargetType,
    targetId: string,
  ): Promise<{ inWishlist: boolean }> {
    void userId;
    return httpClient.get(`${base()}/wishlist/check/${targetType}/${targetId}`);
  },

  async checkWishlist(userId: string, itemId: string): Promise<{ inWishlist: boolean }> {
    void userId;
    return this.checkWishlistTarget(userId, 'item', itemId);
  },

  async getUsersWithTargetInWishlist(targetType: WishlistTargetType, targetId: string): Promise<TradingApiList> {
    return httpClient.get(`${base()}/wishlist/target/${targetType}/${targetId}`);
  },

  async getUsersWithItemInWishlist(itemId: string): Promise<TradingApiList> {
    return this.getUsersWithTargetInWishlist('item', itemId);
  },

  async addTargetToWishlist(
    userId: string,
    targetType: WishlistTargetType,
    targetId: string,
    notes?: string,
  ): Promise<TradingApiRecord> {
    void userId;
    return httpClient.post(`${base()}/wishlist`, { targetType, targetId, notes });
  },

  async addTargetToWishlistEntry(
    userId: string,
    targetType: WishlistTargetType,
    targetId: string,
    notes?: string,
  ): Promise<WishlistEntryModel> {
    const raw = await this.addTargetToWishlist(userId, targetType, targetId, notes);
    return mapTradingWishlistToModel(raw);
  },

  async addToWishlist(userId: string, itemId: string, notes?: string): Promise<TradingApiRecord> {
    void userId;
    return this.addTargetToWishlist(userId, 'item', itemId, notes);
  },

  async updateWishlistNotes(id: string, userId: string, notes: string): Promise<TradingApiRecord> {
    void userId;
    return httpClient.patch(`${base()}/wishlist/${id}`, { notes });
  },

  async updateWishlistNotesEntry(id: string, userId: string, notes: string): Promise<WishlistEntryModel> {
    const raw = await this.updateWishlistNotes(id, userId, notes);
    return mapTradingWishlistToModel(raw);
  },

  async updateWishlistTracker(
    id: string,
    userId: string,
    data: {
      trackerEnabled?: boolean;
      trackerMaxPurchaseAmount?: number | null;
      trackerMaxBidAmount?: number | null;
      trackerMaxOfferItems?: number | null;
      trackerInventoryScope?: 'COPIES' | 'SHOWCASE' | 'COPIES_AND_SHOWCASE';
      trackerGeoScope?: 'SAME_CITY' | 'ANYWHERE';
      trackerAllowAutoPurchase?: boolean;
      trackerAllowAutoBid?: boolean;
      trackerAllowAutoTrade?: boolean;
    },
  ): Promise<TradingApiRecord> {
    void userId;
    return httpClient.patch(`${base()}/wishlist/${id}/tracker`, data);
  },

  async updateWishlistTrackerEntry(
    id: string,
    userId: string,
    data: {
      trackerEnabled?: boolean;
      trackerMaxPurchaseAmount?: number | null;
      trackerMaxBidAmount?: number | null;
      trackerMaxOfferItems?: number | null;
      trackerInventoryScope?: 'COPIES' | 'SHOWCASE' | 'COPIES_AND_SHOWCASE';
      trackerGeoScope?: 'SAME_CITY' | 'ANYWHERE';
      trackerAllowAutoPurchase?: boolean;
      trackerAllowAutoBid?: boolean;
      trackerAllowAutoTrade?: boolean;
    },
  ): Promise<WishlistEntryModel> {
    const raw = await this.updateWishlistTracker(id, userId, data);
    return mapTradingWishlistToModel(raw);
  },

  async removeFromWishlist(id: string, userId: string): Promise<{ success: boolean }> {
    void userId;
    return httpClient.delete(`${base()}/wishlist/${id}`);
  },

  // ========================================================================
  // QR Transfer (ephemeral live tokens)
  // ========================================================================

  /**
   * Owner emits an ephemeral QR token (TTL ~120s) bound to one of their assets.
   */
  async issueQrTransfer(input: {
    assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
    assetRecordId: string;
  }): Promise<{ jti: string; expiresAt: number; ttlMs: number }> {
    return httpClient.post(`${base()}/qr-transfer/issue`, input);
  },

  /**
   * Scanner redeems a QR token; server creates a TradingGift PENDING.
   */
  async redeemQrTransfer(input: { jti: string }): Promise<{
    gift: Record<string, unknown>;
    assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
    assetRecordId: string;
    ownerId: string;
  }> {
    return httpClient.post(`${base()}/qr-transfer/redeem`, input);
  },

  /**
   * Owner polls liveness/consumption state of their issued QR token.
   */
  async inspectQrTransfer(jti: string): Promise<{
    alive: boolean;
    consumed?: boolean;
    expiresAt?: number;
    assetType?: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
    assetRecordId?: string;
  }> {
    return httpClient.get(`${base()}/qr-transfer/inspect/${encodeURIComponent(jti)}`);
  },
};
