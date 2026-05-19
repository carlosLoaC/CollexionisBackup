import { getApiBase, httpClient } from './client';

const base = () => getApiBase('social', 'social');

export interface FriendSummary {
  friendshipId: string;
  actorId: string;
  nickname: string | null;
  displayName: string | null;
  avatarUrl: string | null;
  since?: string;
}

interface ListEnvelope<T> {
  data: T[];
}

export const friendsApi = {
  async listFriends(page = 1, limit = 20): Promise<FriendSummary[]> {
    const params = new URLSearchParams({ page: String(page), limit: String(limit) });
    const res = await httpClient.get<ListEnvelope<FriendSummary>>(
      `${base()}/friends?${params.toString()}`,
    );
    return Array.isArray(res?.data) ? res.data : [];
  },
};
