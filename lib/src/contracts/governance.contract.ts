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
  Id: string;
  EntityType: GovernanceEntityType;
  TableName: string;
  FieldName: string;
  EntityId: string;
  OldValue?: string;
  NewValue?: string;
  Payload?: Record<string, unknown>;
  ProposedBy: string;
  CreatedAt: string;
  ClosedAt?: string;
  Status: GovernanceSuggestionStatus;
  Votes: {
    Approve: number;
    Reject: number;
    Total: number;
  };
  ReasonRejection?: string;
  AppliedAt?: string;
};

export type GovernanceVotingFeedSuggestion = GovernanceSuggestion & {
  EntityLabel: string;
  EntityName: string;
  EntityImageUrl?: string | null;
  Votes: GovernanceSuggestion['Votes'] & {
    AudienceSize: number;
    Missing: number;
    YesPercent: number;
    NoPercent: number;
    MissingPercent: number;
    UserVoted: boolean;
    UserVoteType?: 'APPROVE' | 'REJECT';
  };
  ReviewStage: 'PUBLISHER_REVIEW' | 'COMMUNITY_VOTING' | 'SYSTEM_REVIEW' | 'EXPERT_REVIEW';
  PublisherReviewerId?: string | null;
  CanVote: boolean;
  IsCreator: boolean;
};

export type GovernanceAuditFeedEntry = {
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

export type GovernanceAuditFeedResponse = {
  Items: GovernanceAuditFeedEntry[];
  Page: number;
  Limit: number;
  HasMore: boolean;
};

export type GovernanceCreateSuggestionInput = {
  EntityType: GovernanceEntityType;
  TableName: string;
  FieldName: string;
  EntityId: string;
  OldValue?: string;
  NewValue?: string;
  Payload?: Record<string, unknown>;
};

export type GovernanceVoteResponse = {
  Success: boolean;
  Vote: Record<string, unknown>;
};
