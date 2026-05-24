export interface TradingTransfer {
  Id: string;
  TransactionId: string;
  AssetType: 'USER_COLLECTION' | 'USER_ITEM' | 'USER_ITEM_VERSION';
  AssetRecordId: string;
  FromUserId: string;
  ToUserId: string;
  PreviousStatus: string;
  Status: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
  OwnerConfirmedAt?: string | null;
  RecipientConfirmedAt?: string | null;
  CompletedAt?: string | null;
  CreatedAt: string;
  UpdatedAt: string;
}

export interface TradingTransaction {
  Id: string;
  OfferId: string;
  Type: 'EXCHANGE' | 'PURCHASE' | 'BID' | 'GIFT';
  Status: 'PENDING_CONFIRMATION' | 'DISPUTED' | 'COMPLETED' | 'CANCELLED';
  InitiatorUserId: string;
  CounterpartyUserId: string;
  InitiatorConfirmedAt?: string | null;
  CounterpartyConfirmedAt?: string | null;
  AutoAccepted: boolean;
  CreatedAt: string;
  UpdatedAt: string;
  CompletedAt?: string | null;
  transfers?: TradingTransfer[];
  disputes?: TradingDispute[];
  offer?: unknown;
}

export interface TradingDispute {
  Id: string;
  TransactionId: string;
  OpenedByUserId: string;
  Status: 'OPEN' | 'RESOLVED' | 'REJECTED' | 'CANCELLED';
  Reason: string;
  ResolutionAction?: 'RESUME' | 'CANCEL_TRANSACTION' | 'REJECT' | null;
  ResolutionNotes?: string | null;
  ResolvedByUserId?: string | null;
  ResolvedAt?: string | null;
  CreatedAt: string;
  UpdatedAt: string;
  transaction?: TradingTransaction;
}

export type TransactionGuideStepKey =
  | 'DELIVERY_MODE'
  | 'MEETING_ZONE'
  | 'MEETING_PLACE'
  | 'MEETING_DATE'
  | 'MEETING_TIME'
  | 'DAY_STATUS'
  | 'DELIVERY_CONFIRMATION';

export interface TransactionGuideMessage {
  Id: string;
  StepKey: TransactionGuideStepKey;
  Kind: 'SYSTEM_PROMPT' | 'USER_SELECTION';
  PromptKey?: string | null;
  SelectedValue?: string | null;
  Payload?: Record<string, unknown> | null;
  ActorId?: string | null;
  CreatedAt: string;
}

export interface TransactionGuideThread {
  Id: string;
  TransactionId: string;
  CurrentStep: TransactionGuideStepKey;
  DeliveryMode?: 'PRESENCIAL' | 'ENVIO' | null;
  MeetingZone?: string | null;
  MeetingPlaceId?: string | null;
  MeetingPlaceText?: string | null;
  MeetingDate?: string | null;
  MeetingTimeSlot?: string | null;
  LastEvent?: string | null;
  FineApplied?: boolean;
  Status?: 'IN_PROGRESS' | 'COMPLETED' | 'CANCELLED';
  messages: TransactionGuideMessage[];
}

export interface PublicMeetingPlace {
  Id: string;
  Name: string;
  Address?: string | null;
  City?: string | null;
  Zone?: string | null;
  IsSponsored?: boolean;
}

export type WishlistTargetType = 'collection' | 'item' | 'itemVersion';

export interface WishlistEntry {
  Id: string;
  ActorId: string;
  TargetType: 'COLLECTION' | 'ITEM' | 'ITEM_VERSION';
  TargetId: string;
  AdvisorConsumptionLedgerId?: string | null;
  AgentConsumptionLedgerId?: string | null;
  Notes?: string | null;
  TrackerEnabled?: boolean;
  TrackerLastRunAt?: string | null;
  AddedAt: string;
}

export type CreateTradingOfferInput = {
  toUserId: string;
  userItemId?: string;
  userCollectionId?: string;
  userItemVersionId?: string;
  offerType: 'EXCHANGE' | 'PURCHASE' | 'BID';
  offeredUserItemIds?: string[];
  offeredAmount?: number;
  currency?: string;
  message?: string;
};

export type RespondTradingOfferInput = {
  status: 'ACCEPTED' | 'REJECTED';
  responseMessage?: string;
};
