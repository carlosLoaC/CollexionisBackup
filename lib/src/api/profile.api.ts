import { getApiBase, httpClient } from './client';
import type {
	AchievementCreateInput,
	AchievementResponse,
	AdminProfilesQuery,
	AdminProfilesResponse,
	OrganizationSettingsResponse,
	OrganizationSettingsInput,
	ProfileByAuthUserIdResponse,
	ProfileMessageResponse,
	ProfileSettingsResponse,
	ProfileSettingsInput,
	ProfileUpdateInput,
	ReputationOverviewResponse,
	ReputationResponse,
	ReputationUpdateInput,
} from '../contracts/profile.contract';

const base = () => getApiBase('profile');

const PROFILE_CACHE_TTL_MS = 30_000;

type ProfileCacheEntry = {
	value: ProfileByAuthUserIdResponse;
	expiresAt: number;
};

const profileByAuthUserIdCache = new Map<string, ProfileCacheEntry>();
const inflightProfileByAuthUserId = new Map<string, Promise<ProfileByAuthUserIdResponse>>();

function getCachedProfileByAuthUserId(authUserId: string): ProfileByAuthUserIdResponse | null {
	const entry = profileByAuthUserIdCache.get(authUserId);
	if (!entry) return null;
	if (entry.expiresAt <= Date.now()) {
		profileByAuthUserIdCache.delete(authUserId);
		return null;
	}
	return entry.value;
}

function setCachedProfileByAuthUserId(authUserId: string, value: ProfileByAuthUserIdResponse): void {
	profileByAuthUserIdCache.set(authUserId, {
		value,
		expiresAt: Date.now() + PROFILE_CACHE_TTL_MS,
	});
}

function invalidateProfileCaches(): void {
	profileByAuthUserIdCache.clear();
	inflightProfileByAuthUserId.clear();
}

export const profileApi = {
	async getLeaderboard(limit = 100): Promise<ReputationResponse[]> {
		return httpClient.get(`${base()}/individual/leaderboard?limit=${limit}`);
	},

	async getReputation(actorId: string): Promise<ReputationResponse> {
		return httpClient.get(`${base()}/reputation/${actorId}`);
	},

	async getReputationOverview(actorId: string): Promise<ReputationOverviewResponse> {
		return httpClient.get(`${base()}/reputation/${actorId}/overall`);
	},

	async getReputationLeaderboard(limit = 10): Promise<ReputationResponse[]> {
		return httpClient.get(`${base()}/reputation/leaderboard/top?limit=${limit}`);
	},

	async getReputationByBadge(badge: string): Promise<ReputationResponse[]> {
		return httpClient.get(`${base()}/reputation/badge/${encodeURIComponent(badge)}`);
	},

	async updateReputation(actorId: string, data: ReputationUpdateInput): Promise<ReputationResponse> {
		return httpClient.patch(`${base()}/reputation/${actorId}`, data);
	},

	async recordCompletedTransaction(actorId: string): Promise<ReputationResponse> {
		return httpClient.patch(`${base()}/reputation/${actorId}/completed-transaction`, {});
	},

	async adjustTrustScore(actorId: string, amount = 5, reason?: string): Promise<ReputationResponse> {
		const params = new URLSearchParams({ amount: String(amount) });
		if (reason) params.set('reason', reason);
		return httpClient.patch(`${base()}/reputation/${actorId}/trust-score?${params.toString()}`, {});
	},

	async getProfileByAuthUserId(authUserId: string): Promise<ProfileByAuthUserIdResponse> {
		const resolvedAuthUserId = String(authUserId || '').trim();
		if (!resolvedAuthUserId) {
			throw new Error('authUserId is required');
		}

		const cached = getCachedProfileByAuthUserId(resolvedAuthUserId);
		if (cached) {
			return cached;
		}

		const inflight = inflightProfileByAuthUserId.get(resolvedAuthUserId);
		if (inflight) {
			return inflight;
		}

		const request = httpClient
			.get<ProfileByAuthUserIdResponse>(`${base()}/individual/auth/${resolvedAuthUserId}`)
			.then((profile) => {
				setCachedProfileByAuthUserId(resolvedAuthUserId, profile);
				return profile;
			})
			.finally(() => {
				inflightProfileByAuthUserId.delete(resolvedAuthUserId);
			});

		inflightProfileByAuthUserId.set(resolvedAuthUserId, request);
		return request;
	},

	async updateProfile(profileId: string, data: ProfileUpdateInput): Promise<ProfileByAuthUserIdResponse> {
		const result = await httpClient.patch<ProfileByAuthUserIdResponse>(`${base()}/individual/${profileId}`, data);
		invalidateProfileCaches();
		return result;
	},

	async getProfileSettings(profileId: string): Promise<ProfileSettingsResponse> {
		return httpClient.get(`${base()}/individual/${profileId}/settings`);
	},

	async createProfileSettings(profileId: string, data: ProfileSettingsInput): Promise<ProfileSettingsResponse> {
		const result = await httpClient.post<ProfileSettingsResponse>(`${base()}/individual/${profileId}/settings`, data);
		invalidateProfileCaches();
		return result;
	},

	async updateProfileSettings(profileId: string, data: ProfileSettingsInput): Promise<ProfileSettingsResponse> {
		const result = await httpClient.patch<ProfileSettingsResponse>(`${base()}/individual/${profileId}/settings`, data);
		invalidateProfileCaches();
		return result;
	},

	async getOrganizationSettings(organizationId: string): Promise<OrganizationSettingsResponse> {
		return httpClient.get(`${base()}/organization/${organizationId}/settings`);
	},

	async createOrganizationSettings(organizationId: string, data: OrganizationSettingsInput): Promise<OrganizationSettingsResponse> {
		const result = await httpClient.post<OrganizationSettingsResponse>(`${base()}/organization/${organizationId}/settings`, data);
		invalidateProfileCaches();
		return result;
	},

	async updateOrganizationSettings(organizationId: string, data: OrganizationSettingsInput): Promise<OrganizationSettingsResponse> {
		const result = await httpClient.patch<OrganizationSettingsResponse>(`${base()}/organization/${organizationId}/settings`, data);
		invalidateProfileCaches();
		return result;
	},

	async resolveActorId(authUserId: string): Promise<string | null> {
		try {
			const profile = await this.getProfileByAuthUserId(authUserId);
			return profile?.actor?.id || null;
		} catch {
			return null;
		}
	},

	// ===========================
	// ADMIN ENDPOINTS
	// ===========================

	async getAdminProfiles(params: AdminProfilesQuery): Promise<AdminProfilesResponse> {
		const query = new URLSearchParams();
		if (params.page) query.append('page', params.page.toString());
		if (params.limit) query.append('limit', params.limit.toString());
		if (params.role) query.append('role', params.role);
		if (params.status) query.append('status', params.status);
		if (params.search) query.append('search', params.search);

		return httpClient.get(`${base()}/individual/admin/all?${query.toString()}`);
	},

	async activateProfile(profileId: string): Promise<ProfileMessageResponse> {
		return httpClient.patch(`${base()}/individual/admin/${profileId}/activate`, {});
	},

	async suspendProfile(profileId: string): Promise<ProfileMessageResponse> {
		return httpClient.patch(`${base()}/individual/admin/${profileId}/suspend`, {});
	},

	async changeProfileRole(profileId: string, role: string): Promise<ProfileMessageResponse> {
		return httpClient.patch(`${base()}/individual/admin/${profileId}/role`, { role });
	},

	// ===========================
	// ACHIEVEMENT ENDPOINTS
	// ===========================

	async getAllAchievements(): Promise<AchievementResponse[]> {
		return httpClient.get(`${base()}/achievement`);
	},

	async getProfileAchievements(profileId: string): Promise<AchievementResponse[]> {
		return httpClient.get(`${base()}/achievement/profile/${profileId}`);
	},

	async createAchievement(dto: AchievementCreateInput): Promise<AchievementResponse> {
		return httpClient.post(`${base()}/achievement`, dto);
	},

	async unlockAchievement(profileId: string, achievementCode: string): Promise<AchievementResponse> {
		return httpClient.post(`${base()}/achievement/unlock`, { profileId, achievementCode });
	},
};


