import { getApiBase, httpClient } from './client';
import type {
  GovernanceAuditFeedResponse,
  GovernanceCreateSuggestionInput,
  GovernanceEntityType,
  GovernanceSuggestion,
  GovernanceSuggestionStatus,
  GovernanceVoteResponse,
  GovernanceVotingFeedSuggestion,
} from '../contracts/governance.contract';

const base = () => getApiBase('governance', 'governance');

export const governanceApi = {
	async createSuggestion(input: GovernanceCreateSuggestionInput): Promise<GovernanceSuggestion> {
		return httpClient.post<GovernanceSuggestion>(`${base()}/suggestions`, input, {
			credentials: 'include',
		});
	},

	async listSuggestions(filters?: {
		status?: GovernanceSuggestionStatus;
		entityType?: GovernanceEntityType;
		entityId?: string;
	}): Promise<GovernanceSuggestion[]> {
		const params = new URLSearchParams();
		if (filters?.status) params.set('status', filters.status);
		if (filters?.entityType) params.set('entityType', filters.entityType);
		if (filters?.entityId) params.set('entityId', filters.entityId);
		const suffix = params.toString();

		return httpClient.get<GovernanceSuggestion[]>(`${base()}/suggestions${suffix ? `?${suffix}` : ''}`, {
			credentials: 'include',
		});
	},

	async listMyVotingFeed(options?: { mode?: 'actionable' | 'all'; limit?: number }): Promise<GovernanceVotingFeedSuggestion[]> {
		const params = new URLSearchParams();
		if (options?.mode) params.set('mode', options.mode);
		if (Number.isFinite(Number(options?.limit)) && Number(options?.limit) > 0) {
			params.set('limit', String(Math.trunc(Number(options?.limit))));
		}
		const suffix = params.toString();
		return httpClient.get<GovernanceVotingFeedSuggestion[]>(`${base()}/suggestions/me/voting-feed${suffix ? `?${suffix}` : ''}`, {
			credentials: 'include',
		});
	},

	async listMyAuditFeed(options?: { page?: number; limit?: number; actorId?: string; approvedOnly?: boolean }): Promise<GovernanceAuditFeedResponse> {
		const params = new URLSearchParams();
		if (Number.isFinite(Number(options?.page)) && Number(options?.page) > 0) {
			params.set('page', String(Math.trunc(Number(options?.page))));
		}
		if (Number.isFinite(Number(options?.limit)) && Number(options?.limit) > 0) {
			params.set('limit', String(Math.trunc(Number(options?.limit))));
		}
		if (String(options?.actorId || '').trim()) {
			params.set('actorId', String(options?.actorId).trim());
		}
		if (typeof options?.approvedOnly === 'boolean') {
			params.set('approvedOnly', options.approvedOnly ? 'true' : 'false');
		}
		const suffix = params.toString();
		return httpClient.get<GovernanceAuditFeedResponse>(`${base()}/suggestions/me/audit-feed${suffix ? `?${suffix}` : ''}`, {
			credentials: 'include',
		});
	},

	async getSuggestionAuditTimeline(
		id: string,
		options?: { page?: number; limit?: number },
	): Promise<GovernanceAuditFeedResponse> {
		const params = new URLSearchParams();
		if (Number.isFinite(Number(options?.page)) && Number(options?.page) > 0) {
			params.set('page', String(Math.trunc(Number(options?.page))));
		}
		if (Number.isFinite(Number(options?.limit)) && Number(options?.limit) > 0) {
			params.set('limit', String(Math.trunc(Number(options?.limit))));
		}
		const suffix = params.toString();
		return httpClient.get<GovernanceAuditFeedResponse>(`${base()}/suggestions/${id}/audit${suffix ? `?${suffix}` : ''}`, {
			credentials: 'include',
		});
	},

	async voteOnSuggestion(
		id: string,
		voteType: 'APPROVE' | 'REJECT',
		reasoning?: string,
	): Promise<GovernanceVoteResponse> {
		return httpClient.post<GovernanceVoteResponse>(
			`${base()}/suggestions/${id}/votes`,
			{ voteType, reasoning },
			{ credentials: 'include' },
		);
	},
};

