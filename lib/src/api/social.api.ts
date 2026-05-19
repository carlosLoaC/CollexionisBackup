import { getApiBase, httpClient } from './client';
import type {
  ClanDomainStatus,
  ComposedHomeFeedParams,
  HomeFeedResponse,
  MyClanMembership,
} from '../contracts/social.contract';

const base = () => getApiBase('social', 'social');

export interface ClanMemberSummary {
  id: string;
  clanId: string;
  actorId: string;
  role: string;
  joinedAt?: string;
  nickname: string | null;
  displayName: string | null;
  avatarUrl: string | null;
}

interface ListEnvelope<T> {
  data: T[];
}

export const socialApi = {
  async getClansStatus(): Promise<ClanDomainStatus> {
    return httpClient.get<ClanDomainStatus>(`${base()}/clans/status`);
  },

  async getMyClan(): Promise<MyClanMembership | null> {
    return httpClient.get<MyClanMembership | null>(`${base()}/clans/me`);
  },

  async getClanMembers(clanId: string, page = 1, limit = 50): Promise<ClanMemberSummary[]> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    const res = await httpClient.get<ListEnvelope<ClanMemberSummary>>(
      `${base()}/clans/${clanId}/members?${params.toString()}`,
    );
    return Array.isArray(res?.data) ? res.data : [];
  },

  async getComposedHomeFeed(params: ComposedHomeFeedParams = {}): Promise<HomeFeedResponse> {
    const qs = new URLSearchParams();
    if (params.page !== undefined) qs.set('page', String(params.page));
    if (params.limit !== undefined) qs.set('limit', String(params.limit));
    if (params.placement) qs.set('placement', params.placement);
    if (params.countryCode) qs.set('countryCode', params.countryCode);
    if (params.language) qs.set('language', params.language);
    if (params.sessionDepth !== undefined) qs.set('sessionDepth', String(params.sessionDepth));
    if (params.interactionScore !== undefined) qs.set('interactionScore', String(params.interactionScore));
    if (params.fatigueScore !== undefined) qs.set('fatigueScore', String(params.fatigueScore));
    if (params.noveltyPreference !== undefined) qs.set('noveltyPreference', String(params.noveltyPreference));
    const query = qs.toString();
    return httpClient.get<HomeFeedResponse>(`${base()}/feed/composed${query ? `?${query}` : ''}`);
  },
};
