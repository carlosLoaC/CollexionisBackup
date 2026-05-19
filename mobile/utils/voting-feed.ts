import { GovernanceVotingFeedSuggestion } from '@collexionis/lib';

export type VoteDirection = 'APPROVE' | 'REJECT';
export type VotingFilter = 'pending' | 'active' | 'closed';

const OPEN_STATUSES = new Set(['OPEN', 'PENDING_PUBLISHER', 'PENDING_COMMUNITY', 'PENDING_SYSTEM', 'PENDING_EXPERT']);

export function applyOptimisticVoteUpdate(
  rows: GovernanceVotingFeedSuggestion[],
  suggestionId: string,
  direction: VoteDirection,
): GovernanceVotingFeedSuggestion[] {
  return rows.map((row) => {
    if (row.Id !== suggestionId) return row;
    if (!OPEN_STATUSES.has(row.Status) || row.IsCreator || !row.CanVote) return row;

    const nextApprove = row.Votes.Approve + (direction === 'APPROVE' ? 1 : 0);
    const nextReject = row.Votes.Reject + (direction === 'REJECT' ? 1 : 0);
    const totalVotes = nextApprove + nextReject + 1;
    const audienceSize = Math.max(1, row.Votes.AudienceSize || totalVotes);
    const totalForPercent = Math.max(1, audienceSize);
    const missing = Math.max(0, audienceSize - totalVotes);

    return {
      ...row,
      CanVote: false,
      Votes: {
        ...row.Votes,
        Approve: nextApprove,
        Reject: nextReject,
        Total: nextApprove + nextReject,
        Missing: missing,
        YesPercent: Number(((nextApprove / totalForPercent) * 100).toFixed(1)),
        NoPercent: Number((((nextReject) / totalForPercent) * 100).toFixed(1)),
        MissingPercent: Number(((missing / totalForPercent) * 100).toFixed(1)),
        UserVoted: true,
        UserVoteType: direction,
      },
    };
  });
}

export function pickFirstAvailableVotingFilter(grouped: {
  pending: GovernanceVotingFeedSuggestion[];
  active: GovernanceVotingFeedSuggestion[];
  closed: GovernanceVotingFeedSuggestion[];
}): VotingFilter {
  if (grouped.pending.length > 0) return 'pending';
  if (grouped.active.length > 0) return 'active';
  return 'closed';
}
