import { getApiBase, httpClient } from './client';
import type {
  DeregisterPushTokenRequest,
  GovernanceNotification,
  GovernanceNotificationListResponse,
  NotificationStatus,
  RegisterPushTokenRequest,
} from '../contracts/notifications.contract';

const base = () => getApiBase('notifications', 'notifications');

export const notificationsApi = {
	async listMyNotifications(options?: {
		status?: NotificationStatus;
		page?: number;
		limit?: number;
	}): Promise<GovernanceNotificationListResponse> {
		const params = new URLSearchParams();
		if (options?.status) params.set('status', options.status);
		if (options?.page) params.set('page', String(options.page));
		if (options?.limit) params.set('limit', String(options.limit));

		const suffix = params.toString();
		return httpClient.get<GovernanceNotificationListResponse>(`${base()}${suffix ? `?${suffix}` : ''}`);
	},

	async getUnreadCount(): Promise<{ unread: number }> {
		return httpClient.get<{ unread: number }>(`${base()}/unread-count`);
	},

	async markNotificationRead(id: string): Promise<GovernanceNotification> {
		return httpClient.patch<GovernanceNotification>(`${base()}/${id}`, { status: 'READ' });
	},

	async archiveNotification(id: string): Promise<GovernanceNotification> {
		return httpClient.patch<GovernanceNotification>(`${base()}/${id}`, { status: 'ARCHIVED' });
	},

	async registerPushToken(token: string, platform: 'ios' | 'android' | 'web'): Promise<void> {
		await httpClient.post(`${getApiBase('notifications', 'push-tokens')}`, { token, platform } satisfies RegisterPushTokenRequest);
	},

	async deregisterPushToken(token: string): Promise<void> {
		await httpClient.post<void>(`${getApiBase('notifications', 'push-tokens')}/remove`, { token } satisfies DeregisterPushTokenRequest);
	},
};
