export type GovernanceEntityType =
  | 'COLLECTION'
  | 'ITEM'
  | 'ITEM_VERSION'
  | 'PUBLISHER'
  | 'COLLECTION_TYPE'
  | 'COLLECTION_TAG';

export type GovernanceSuggestionStatus =
  | 'OPEN'
  | 'PENDING_PUBLISHER'
  | 'PENDING_COMMUNITY'
  | 'PENDING_SYSTEM'
  | 'PENDING_EXPERT'
  | 'APPROVED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'CANCELLED';

export type GovernanceSuggestion = {
  id: string;
  entityType: GovernanceEntityType;
  tableName: string;
  fieldName: string;
  entityId: string;
  oldValue?: string;
  newValue?: string;
  payload?: Record<string, unknown>;
  proposedBy: string;
  createdAt: string;
  closedAt?: string;
  status: GovernanceSuggestionStatus;
  votes: {
    approve: number;
    reject: number;
    total: number;
  };
  reasonRejection?: string;
  appliedAt?: string;
};

export type GovernanceVotingFeedSuggestion = GovernanceSuggestion & {
  entityLabel: string;
  entityName: string;
  entityImageUrl?: string | null;
  votes: GovernanceSuggestion['votes'] & {
    audienceSize: number;
    missing: number;
    yesPercent: number;
    noPercent: number;
    missingPercent: number;
    userVoted: boolean;
    userVoteType?: 'APPROVE' | 'REJECT';
  };
  reviewStage: 'PUBLISHER_REVIEW' | 'COMMUNITY_VOTING' | 'SYSTEM_REVIEW' | 'EXPERT_REVIEW';
  publisherReviewerId?: string | null;
  canVote: boolean;
  isCreator: boolean;
};

export type GovernanceAuditFeedEntry = {
  id: string;
  suggestionId: string;
  timestamp: string;
  eventType: string;
  action: string;
  actor: {
    id: string | null;
    raw: string;
    type: string;
    decisionSource: string;
  };
  suggestion: {
    id: string;
    status: string;
    entityType: string;
    entityId: string;
    fieldName: string;
    oldValue: string | null;
    newValue: string | null;
    entityLabel: string;
    entityName: string;
    entityImageUrl?: string | null;
  };
  details: Record<string, unknown>;
};

export type GovernanceAuditFeedResponse = {
  items: GovernanceAuditFeedEntry[];
  page: number;
  limit: number;
  hasMore: boolean;
};

export type GovernanceCreateSuggestionInput = {
  entityType: GovernanceEntityType;
  tableName: string;
  fieldName: string;
  entityId: string;
  oldValue?: string;
  newValue?: string;
  payload?: Record<string, unknown>;
};

export type GovernanceVoteResponse = {
  success: boolean;
  vote: Record<string, unknown>;
};
