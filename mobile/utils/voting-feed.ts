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
    if (row.id !== suggestionId) return row;
    if (!OPEN_STATUSES.has(row.status) || row.isCreator || !row.canVote) return row;

    const nextApprove = row.votes.approve + (direction === 'APPROVE' ? 1 : 0);
    const nextReject = row.votes.reject + (direction === 'REJECT' ? 1 : 0);
    const totalVotes = nextApprove + nextReject + 1;
    const audienceSize = Math.max(1, row.votes.audienceSize || totalVotes);
    const totalForPercent = Math.max(1, audienceSize);
    const missing = Math.max(0, audienceSize - totalVotes);

    return {
      ...row,
      canVote: false,
      votes: {
        ...row.votes,
        approve: nextApprove,
        reject: nextReject,
        total: nextApprove + nextReject,
        missing,
        yesPercent: Number(((nextApprove / totalForPercent) * 100).toFixed(1)),
        noPercent: Number((((nextReject) / totalForPercent) * 100).toFixed(1)),
        missingPercent: Number(((missing / totalForPercent) * 100).toFixed(1)),
        userVoted: true,
        userVoteType: direction,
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
