import type { TransactionGuideStepKey, WishlistTargetType } from '../contracts/trading.contracts';

export interface MarketplaceItem {
  id: string;
  type: 'collection' | 'item' | 'itemVersion';
  userId: string;
  status: 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';
  entityId: string;
  collectionId?: string;
  name: string;
  slug: string;
  imageUrl: string;
  itemNumber?: string;
  collectionName?: string;
  collectionYear?: number;
  itemsCount?: number;
  ownedItemsCount?: number;
  rarity?: string;
  typeName?: string;
  condition: string;
  acquisitionType?: string;
  pricePaid?: number;
  askingPrice?: number;
  marketMinPrice?: number;
  marketAvgPrice?: number;
  marketMaxPrice?: number;
  currentEstimatedValue?: number;
  templateMarketValue?: number;
  inventoryValue?: number;
  collectionCompletion?: number;
  collectionMarketValue?: number;
  collectionInventoryValue?: number;
  currency: string;
  nickname?: string;
  location?: string;
  storageReference?: string;
  distanceKm?: number;
  distanceLabel?: string;
  /**
   * Owner public identity surface (Vitrina Pública). These fields are
   * deliberately public-safe (displayName + city + avatar URL) — no email,
   * no profile id, no private settings. Used by the showcase card to render
   * the OwnerChip on top of the image so the social proof is visible at
   * a glance.
   */
  ownerDisplayName?: string;
  ownerAvatarUrl?: string;
  ownerCity?: string;
  /**
   * Owner country (full name preferred, falls back to ISO country code when
   * the readable name is not available). Public-safe; used by the showcase
   * card to render `Ciudad, País · 1.2 km · Muy cerca` on the owner line.
   */
  ownerCountry?: string;
  notes?: string;
  specialCharacteristics?: string;
  description?: string;
  publisherName?: string;
  edition?: string;
  series?: string;
  officialUrl?: string;
  releaseDate?: string;
  isLimitedEdition?: boolean;
  totalPrintRun?: number;
  subset?: string;
  isChase?: boolean;
  isPromo?: boolean;
  isError?: boolean;
  versionName?: string;
  versionCode?: string;
  colorVariant?: string;
  finish?: string;
  serialNumberRange?: string;
  autographDetails?: string;
  gradingService?: string;
  gradeValue?: string;
  updatedAt: string;
  createdAt: string;
  needsItem: boolean;
  mutualMatch: boolean;
  perfectMatch?: boolean;
  collectionTagId?: string;
  collectionTagName?: string;
  matchLevel?: 'none' | 'needs' | 'mutual' | 'chain';
  highlight?: 'none' | 'gold' | 'orange';
  pulse?: boolean;
  matchTier?: 'NA' | 'M' | 'FM';
  exchangeOptions?: Array<{
    type: 'collection' | 'item' | 'itemVersion';
    userItemId: string;
    entityId: string;
    name: string;
    imageUrl: string;
    nickname?: string;
    collectionId?: string;
    collectionName?: string;
    collectionTagName?: string;
    itemNumber?: string;
    rarity?: string;
    condition?: string;
    inventoryValue?: number;
    currency?: string;
  }>;
  chainCandidates?: Array<{
    viaListingId: string;
    viaOwnerId: string;
    viaType: 'collection' | 'item' | 'itemVersion';
    viaEntityId: string;
    offerUserItemId: string;
  }>;
}

export interface MarketplaceStats {
  totalItems: number;
  needsItemCount: number;
  mutualMatchCount: number;
  perfectMatchCount: number;
  forSaleCount: number;
  forTradeCount: number;
  forAuctionCount: number;
}

export interface MarketplaceResponse {
  items: MarketplaceItem[];
  total: number;
  stats?: MarketplaceStats;
}

export interface TradingAssetDetailModel {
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
  completionPercentage?: number;
}

export interface TradingOfferModel {
  id: string;
  status: string;
  fromUserId?: string;
  toUserId?: string;
  userCollectionId?: string;
  userItemId?: string;
  targetUserId?: string;
  counterpartyUserId?: string;
  userId?: string;
  createdAt?: string;
  updatedAt?: string;
  message?: string;
  responseMessage?: string;
  offerType?: string;
  currency?: string;
  offeredAmount?: number;
  totalOfferedValue?: number;
  offeredUserItemIds?: string[];
  offeredDetails?: TradingAssetDetailModel[];
  targetDetail?: TradingAssetDetailModel;
  raw: any;
}

export interface TradingTransferModel {
  id: string;
  transactionId: string;
  assetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
  assetRecordId: string;
  fromUserId: string;
  toUserId: string;
  previousStatus: string;
  status: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
  ownerConfirmedAt?: string | null;
  recipientConfirmedAt?: string | null;
  completedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  assetDetail?: TradingAssetDetailModel | null;
  offerTargetDetail?: TradingAssetDetailModel | null;
  offeredDetails?: TradingAssetDetailModel[];
  raw: any;
}

export interface TradingTransactionModel {
  id: string;
  offerId: string;
  type: 'EXCHANGE' | 'PURCHASE' | 'BID' | 'GIFT';
  status: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
  initiatorUserId: string;
  counterpartyUserId: string;
  initiatorConfirmedAt?: string | null;
  counterpartyConfirmedAt?: string | null;
  autoAccepted: boolean;
  createdAt: string;
  updatedAt: string;
  completedAt?: string | null;
  transfers?: TradingTransferModel[];
  disputes?: TradingDisputeModel[];
  offerAmount?: number;
  offerCurrency?: string;
  offerType?: string;
  viewerPerspective?: 'sender' | 'receiver' | 'unknown' | string;
  offerTargetDetail?: TradingAssetDetailModel | null;
  offeredDetails?: TradingAssetDetailModel[];
  initiatorActor?: any;
  counterpartyActor?: any;
  initiatorDisplayName?: string;
  counterpartyDisplayName?: string;
  raw: any;
}

export interface TradingDisputeModel {
  id: string;
  transactionId: string;
  openedByUserId: string;
  status: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED';
  reason: string;
  resolutionAction?: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT' | null;
  resolutionNotes?: string | null;
  resolvedByUserId?: string | null;
  resolvedAt?: string | null;
  createdAt: string;
  updatedAt: string;
  transaction?: TradingTransactionModel;
  raw: any;
}

export interface TransactionGuideMessageModel {
  id: string;
  stepKey: TransactionGuideStepKey;
  kind: 'SYSTEM_PROMPT' | 'USER_SELECTION';
  promptKey?: string | null;
  selectedValue?: string | null;
  payload?: Record<string, unknown> | null;
  actorId?: string | null;
  createdAt: string;
  raw: any;
}

export interface TransactionGuideThreadModel {
  id: string;
  transactionId: string;
  currentStep: TransactionGuideStepKey;
  deliveryMode?: 'PRESENCIAL' | 'ENVIO' | null;
  meetingZone?: string | null;
  meetingPlaceId?: string | null;
  meetingPlaceText?: string | null;
  meetingDate?: string | null;
  meetingTimeSlot?: string | null;
  lastEvent?: string | null;
  fineApplied?: boolean;
  status?: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  messages: TransactionGuideMessageModel[];
  raw: any;
}

export interface PublicMeetingPlaceModel {
  id: string;
  name: string;
  address?: string | null;
  city?: string | null;
  zone?: string | null;
  isSponsored?: boolean;
  raw: any;
}

export interface WishlistEntryModel {
  id: string;
  actorId?: string;
  targetType: 'COLLECTION' | 'ITEM' | 'ITEM_VERSION';
  targetId: string;
  advisorConsumptionLedgerId?: string | null;
  agentConsumptionLedgerId?: string | null;
  notes?: string | null;
  trackerEnabled: boolean;
  trackerLastRunAt?: string | null;
  addedAt?: string;
  raw: any;
}

export type WishlistTargetTypeModel = WishlistTargetType;
