export type ClanDomainStatus = {
  domain: 'clans' | string;
  status: string;
  service: 'social' | string;
  timestamp: string;
};

export type ClanSummary = {
  id: string;
  name: string;
  slug?: string;
  description?: string | null;
  imageUrl?: string | null;
  bannerUrl?: string | null;
  isPublic?: boolean;
  maxMembers?: number | null;
  membersCount?: number;
};

export type MyClanMembership = {
  actorId: string;
  clanId: string;
  role: string;
  joinedAt?: string;
  clan: ClanSummary;
};

export type HomeFeedCardType =
  | 'USER_POST'
  | 'SYSTEM_EVENT'
  | 'SPONSORED_AD'
  | 'COLLECTION_HIGHLIGHT'
  | 'TRADE_ACTIVITY'
  | 'WIKI_UPDATE';

export interface HomeFeedCardBase {
  id: string;
  type: HomeFeedCardType;
  createdAt?: string;
}

export interface HomeFeedCardUserPost extends HomeFeedCardBase {
  type: 'USER_POST';
  payload: {
    title?: string | null;
    content: string;
    authorId?: string;
  };
}

export interface HomeFeedCardSystemEvent extends HomeFeedCardBase {
  type: 'SYSTEM_EVENT';
  payload: {
    title?: string | null;
    renderedBody: string;
    severity?: string;
    imageUrl?: string | null;
    ctaLabel?: string | null;
    templateKey?: string;
  };
}

export interface HomeFeedCardSponsoredAd extends HomeFeedCardBase {
  type: 'SPONSORED_AD';
  payload: {
    campaignId: string;
    title?: string | null;
    body?: string | null;
    imageUrl?: string | null;
    ctaLabel?: string | null;
    ctaUrl?: string | null;
  };
}

export interface HomeFeedCardGeneric extends HomeFeedCardBase {
  type: Exclude<HomeFeedCardType, 'USER_POST' | 'SYSTEM_EVENT' | 'SPONSORED_AD'>;
  payload: Record<string, unknown>;
}

export type HomeFeedCard =
  | HomeFeedCardUserPost
  | HomeFeedCardSystemEvent
  | HomeFeedCardSponsoredAd
  | HomeFeedCardGeneric;

export interface AdInsertionHint {
  position: number;
  [key: string]: unknown;
}

export interface HomeFeedResponse {
  data: HomeFeedCard[];
  meta?: {
    total?: number;
    page?: number;
    adLoadRatio?: number;
    adInsertions?: AdInsertionHint[];
    policy?: {
      variant?: 'A' | 'B' | null;
      [key: string]: unknown;
    };
  };
}

export interface ComposedHomeFeedParams {
  page?: number;
  limit?: number;
  placement?: string;
  countryCode?: string;
  language?: string;
  sessionDepth?: number;
  interactionScore?: number;
  fatigueScore?: number;
  noveltyPreference?: number;
}
