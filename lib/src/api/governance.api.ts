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
		Status?: GovernanceSuggestionStatus;
		EntityType?: GovernanceEntityType;
		EntityId?: string;
	}): Promise<GovernanceSuggestion[]> {
		const params = new URLSearchParams();
		if (filters?.Status) params.set('Status', filters.Status);
		if (filters?.EntityType) params.set('EntityType', filters.EntityType);
		if (filters?.EntityId) params.set('EntityId', filters.EntityId);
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
			params.set('Page', String(Math.trunc(Number(options?.page))));
		}
		if (Number.isFinite(Number(options?.limit)) && Number(options?.limit) > 0) {
			params.set('Limit', String(Math.trunc(Number(options?.limit))));
		}
		if (String(options?.actorId || '').trim()) {
			params.set('ActorId', String(options?.actorId).trim());
		}
		if (typeof options?.approvedOnly === 'boolean') {
			params.set('ApprovedOnly', options.approvedOnly ? 'true' : 'false');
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
			params.set('Page', String(Math.trunc(Number(options?.page))));
		}
		if (Number.isFinite(Number(options?.limit)) && Number(options?.limit) > 0) {
			params.set('Limit', String(Math.trunc(Number(options?.limit))));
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

	async createReport(input: {
		EntityType: 'COLLECTION' | 'ITEM' | 'ITEM_VERSION' | 'COLLECTION_TAG' | 'COLLECTION_TYPE' | 'PUBLISHER';
		EntityId: string;
		Reason:
			| 'COPY_OF_ORIGINAL'
			| 'RULES_INFRINGEMENT'
			| 'INAPPROPRIATE_CONTENT'
			| 'SPAM_OR_LOW_QUALITY'
			| 'WRONG_DATA'
			| 'OTHER';
		OriginalEntityType?:
			| 'COLLECTION'
			| 'ITEM'
			| 'ITEM_VERSION'
			| 'COLLECTION_TAG'
			| 'COLLECTION_TYPE'
			| 'PUBLISHER';
		OriginalEntityId?: string;
		Description?: string;
	}): Promise<{ Id: string; Status: string; AggregateCount: number }> {
		return httpClient.post(`${base()}/reports`, input, { credentials: 'include' });
	},

	async listContentReports(filters?: {
		EntityType?: ContentReportEntityTypeFilter;
		EntityId?: string;
		Status?: ContentReportStatusFilter;
		Limit?: number;
		Offset?: number;
	}): Promise<{ items: ContentReportItem[]; total: number }> {
		const params = new URLSearchParams();
		if (filters?.EntityType) params.set('EntityType', filters.EntityType);
		if (filters?.EntityId) params.set('EntityId', filters.EntityId);
		if (filters?.Status) params.set('Status', filters.Status);
		if (Number.isFinite(filters?.Limit) && Number(filters?.Limit) > 0) {
			params.set('Limit', String(Math.trunc(Number(filters?.Limit))));
		}
		if (Number.isFinite(filters?.Offset) && Number(filters?.Offset) >= 0) {
			params.set('Offset', String(Math.trunc(Number(filters?.Offset))));
		}
		const suffix = params.toString();
		return httpClient.get<{ items: ContentReportItem[]; total: number }>(
			`${base()}/reports${suffix ? `?${suffix}` : ''}`,
			{ credentials: 'include' },
		);
	},

	async resolveContentReport(
		id: string,
		decision: 'RESOLVED_VALID' | 'RESOLVED_INVALID',
		notes?: string,
	): Promise<ContentReportItem> {
		return httpClient.post<ContentReportItem>(
			`${base()}/reports/${id}/resolve`,
			{ decision, notes },
			{ credentials: 'include' },
		);
	},

	async getSimilarityStats(): Promise<SimilarityStatsResponse> {
		return httpClient.get<SimilarityStatsResponse>(`${base()}/similarity/stats`, {
			credentials: 'include',
		});
	},

	async previewWikiMerge(input: WikiMergeInput): Promise<WikiMergePreview> {
		return httpClient.post<WikiMergePreview>(`${base()}/merge/preview`, input, {
			credentials: 'include',
		});
	},

	async executeWikiMerge(input: WikiMergeInput & { reason?: string }): Promise<WikiMergeResult> {
		return httpClient.post<WikiMergeResult>(`${base()}/merge`, input, {
			credentials: 'include',
		});
	},

	async getSystemDecisionQueue(options?: { page?: number; limit?: number }): Promise<GovernanceSuggestion[]> {
		const params = new URLSearchParams();
		if (Number.isFinite(Number(options?.page)) && Number(options?.page) > 0) {
			params.set('Page', String(Math.trunc(Number(options?.page))));
		}
		if (Number.isFinite(Number(options?.limit)) && Number(options?.limit) > 0) {
			params.set('Limit', String(Math.trunc(Number(options?.limit))));
		}
		const suffix = params.toString();
		return httpClient.get<GovernanceSuggestion[]>(
			`${base()}/suggestions/queue/system${suffix ? `?${suffix}` : ''}`,
			{ credentials: 'include' },
		);
	},

	async getExpertDecisionQueue(options?: { page?: number; limit?: number }): Promise<GovernanceSuggestion[]> {
		const params = new URLSearchParams();
		if (Number.isFinite(Number(options?.page)) && Number(options?.page) > 0) {
			params.set('Page', String(Math.trunc(Number(options?.page))));
		}
		if (Number.isFinite(Number(options?.limit)) && Number(options?.limit) > 0) {
			params.set('Limit', String(Math.trunc(Number(options?.limit))));
		}
		const suffix = params.toString();
		return httpClient.get<GovernanceSuggestion[]>(
			`${base()}/suggestions/queue/expert${suffix ? `?${suffix}` : ''}`,
			{ credentials: 'include' },
		);
	},

	async systemDecide(
		suggestionId: string,
		decision: 'APPROVE' | 'REJECT' | 'ESCALATE_EXPERT',
		reasoning?: string,
	): Promise<{ success: boolean }> {
		return httpClient.post<{ success: boolean }>(
			`${base()}/suggestions/${suggestionId}/system-decide`,
			{ decision, reasoning },
			{ credentials: 'include' },
		);
	},

	async expertDecide(
		suggestionId: string,
		decision: 'APPROVE' | 'REJECT',
		reasoning?: string,
	): Promise<{ success: boolean }> {
		return httpClient.post<{ success: boolean }>(
			`${base()}/suggestions/${suggestionId}/expert-decide`,
			{ decision, reasoning },
			{ credentials: 'include' },
		);
	},
};

export type WikiMergeEntityType =
	| 'PUBLISHER'
	| 'COLLECTION_TYPE'
	| 'COLLECTION_TAG'
	| 'COLLECTION'
	| 'ITEM'
	| 'ITEM_VERSION';

export type WikiMergeInput = {
	entityType: WikiMergeEntityType;
	sourceId: string;
	canonicalId: string;
};

export type WikiMergePreview = {
	entityType: WikiMergeEntityType;
	sourceId: string;
	canonicalId: string;
	sourceName: string;
	canonicalName: string;
	impact: Record<string, number>;
};

export type WikiMergeResult = WikiMergePreview & {
	appliedAt: string;
	adminActorId: string;
	reason: string | null;
};

export type ContentReportEntityTypeFilter =
	| 'COLLECTION'
	| 'ITEM'
	| 'ITEM_VERSION'
	| 'COLLECTION_TAG'
	| 'COLLECTION_TYPE'
	| 'PUBLISHER';

export type ContentReportStatusFilter =
	| 'PENDING'
	| 'AUTO_RESOLVED'
	| 'ESCALATED_COMMUNITY'
	| 'ESCALATED_EXPERT'
	| 'RESOLVED_VALID'
	| 'RESOLVED_INVALID'
	| 'CANCELLED';

export type ContentReportReasonValue =
	| 'COPY_OF_ORIGINAL'
	| 'RULES_INFRINGEMENT'
	| 'INAPPROPRIATE_CONTENT'
	| 'SPAM_OR_LOW_QUALITY'
	| 'WRONG_DATA'
	| 'OTHER';

export type ContentReportItem = {
	Id: string;
	EntityType: ContentReportEntityTypeFilter;
	EntityId: string;
	ReporterActorId: string;
	Reason: ContentReportReasonValue;
	OriginalEntityType?: ContentReportEntityTypeFilter | null;
	OriginalEntityId?: string | null;
	Description?: string | null;
	Status: ContentReportStatusFilter;
	AggregateCount: number;
	ResolvedAt?: string | null;
	ResolvedByActorId?: string | null;
	ResolutionNotes?: string | null;
	CreatedAt: string;
	UpdatedAt: string;
};

export type SimilaritySuggestionStatus =
	| 'PENDING'
	| 'SIMILARITY_CHECK'
	| 'PUBLISHER_REVIEW'
	| 'COMMUNITY_VOTING'
	| 'SYSTEM_REVIEW'
	| 'APPROVED'
	| 'REJECTED'
	| 'MERGED';

export type SimilarityEntityStats = {
	entityType:
		| 'PUBLISHER'
		| 'COLLECTION_TYPE'
		| 'COLLECTION_TAG'
		| 'COLLECTION'
		| 'ITEM'
		| 'ITEM_VERSION';
	total: number;
	byStatus: Record<SimilaritySuggestionStatus, number>;
	createdLast7d: number;
	createdLast30d: number;
};

export type SimilarityStatsResponse = {
	generatedAt: string;
	entities: SimilarityEntityStats[];
	totals: {
		total: number;
		byStatus: Record<SimilaritySuggestionStatus, number>;
		pendingDecisionTotal: number;
		approvedTotal: number;
		rejectedTotal: number;
		mergedTotal: number;
	};
};

