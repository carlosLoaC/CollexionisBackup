import { BadRequestException } from '@nestjs/common';
import { SuggestionStatus } from '@collexionis/lib/prisma-client';

export type WikiSuggestionTransitionReason =
  | 'SIMILARITY_AUTO_APPROVE'
  | 'SIMILARITY_PUBLISHER_REVIEW'
  | 'SIMILARITY_COMMUNITY_VOTE'
  | 'SIMILARITY_SYSTEM_REVIEW'
  | 'PUBLISHER_APPROVED'
  | 'PUBLISHER_REJECTED'
  | 'COMMUNITY_APPROVED'
  | 'COMMUNITY_REJECTED'
  | 'COMMUNITY_EXPIRED'
  | 'SYSTEM_APPROVED'
  | 'SYSTEM_REJECTED'
  | 'SYSTEM_MERGED'
  | 'RECHECK_APPROVED'
  | 'RECHECK_SYSTEM_REVIEW';

const WIKI_ALLOWED_TRANSITIONS: Readonly<Record<SuggestionStatus, ReadonlySet<SuggestionStatus>>> = {
  [SuggestionStatus.PENDING]: new Set([
    SuggestionStatus.APPROVED,
    SuggestionStatus.PUBLISHER_REVIEW,
    SuggestionStatus.COMMUNITY_VOTING,
    SuggestionStatus.SYSTEM_REVIEW,
    SuggestionStatus.REJECTED,
  ]),
  [SuggestionStatus.SIMILARITY_CHECK]: new Set([
    SuggestionStatus.APPROVED,
    SuggestionStatus.PUBLISHER_REVIEW,
    SuggestionStatus.COMMUNITY_VOTING,
    SuggestionStatus.SYSTEM_REVIEW,
    SuggestionStatus.REJECTED,
  ]),
  [SuggestionStatus.PUBLISHER_REVIEW]: new Set([
    SuggestionStatus.APPROVED,
    SuggestionStatus.REJECTED,
    SuggestionStatus.COMMUNITY_VOTING,
    SuggestionStatus.SYSTEM_REVIEW,
  ]),
  [SuggestionStatus.COMMUNITY_VOTING]: new Set([
    SuggestionStatus.APPROVED,
    SuggestionStatus.REJECTED,
    SuggestionStatus.SYSTEM_REVIEW,
  ]),
  [SuggestionStatus.SYSTEM_REVIEW]: new Set([
    SuggestionStatus.APPROVED,
    SuggestionStatus.REJECTED,
    SuggestionStatus.MERGED,
    SuggestionStatus.PUBLISHER_REVIEW,
    SuggestionStatus.COMMUNITY_VOTING,
  ]),
  [SuggestionStatus.APPROVED]: new Set([
    SuggestionStatus.MERGED,
    SuggestionStatus.REJECTED,
  ]),
  [SuggestionStatus.REJECTED]: new Set([
    SuggestionStatus.MERGED,
  ]),
  [SuggestionStatus.MERGED]: new Set([]),
};

export function assertWikiSuggestionTransition(
  from: SuggestionStatus,
  to: SuggestionStatus,
): void {
  const allowed = WIKI_ALLOWED_TRANSITIONS[from];
  if (!allowed || !allowed.has(to)) {
    throw new BadRequestException(
      `Invalid wiki suggestion transition: ${from} -> ${to}`,
    );
  }
}

export function resolveWikiCreationStateFromSimilarity(decision: SuggestionStatus): {
  status: SuggestionStatus;
  reason: WikiSuggestionTransitionReason;
} {
  switch (decision) {
    case SuggestionStatus.APPROVED:
      return {
        status: SuggestionStatus.APPROVED,
        reason: 'SIMILARITY_AUTO_APPROVE',
      };
    case SuggestionStatus.PUBLISHER_REVIEW:
      return {
        status: SuggestionStatus.PUBLISHER_REVIEW,
        reason: 'SIMILARITY_PUBLISHER_REVIEW',
      };
    case SuggestionStatus.COMMUNITY_VOTING:
      return {
        status: SuggestionStatus.COMMUNITY_VOTING,
        reason: 'SIMILARITY_COMMUNITY_VOTE',
      };
    case SuggestionStatus.SYSTEM_REVIEW:
      return {
        status: SuggestionStatus.SYSTEM_REVIEW,
        reason: 'SIMILARITY_SYSTEM_REVIEW',
      };
    default:
      return {
        status: SuggestionStatus.SYSTEM_REVIEW,
        reason: 'SIMILARITY_SYSTEM_REVIEW',
      };
  }
}
