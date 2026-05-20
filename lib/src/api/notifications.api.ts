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
		if (options?.status) params.set('Status', options.status);
		if (options?.page) params.set('Page', String(options.page));
		if (options?.limit) params.set('Limit', String(options.limit));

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

// ==========================================================================
// CLIENT INCIDENT REPORTS
// Anonymous-friendly endpoint to capture client-side errors for the rapid
// response team. Used by mobile and web tabs whenever a render/data load
// fails. Backed by ClientIncidentReport in shared.prisma.
// ==========================================================================

export type ClientIncidentSeverity = 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';

export type ClientIncidentPlatform = 'MOBILE_ANDROID' | 'MOBILE_IOS' | 'WEB' | 'UNKNOWN';

export interface ClientIncidentReportInput {
	tabKey: string;
	message: string;
	endpoint?: string | null;
	errorCode?: string | null;
	statusCode?: number | null;
	stack?: string | null;
	context?: Record<string, unknown> | null;
	platform?: ClientIncidentPlatform;
	appVersion?: string | null;
	buildNumber?: string | null;
	osVersion?: string | null;
	deviceModel?: string | null;
	locale?: string | null;
	countryCode?: string | null;
	userAgent?: string | null;
	traceId?: string | null;
	severity?: ClientIncidentSeverity;
}

export interface ClientIncidentReportResponse {
	id: string;
	success: true;
}

export const incidentsApi = {
	async report(input: ClientIncidentReportInput): Promise<ClientIncidentReportResponse> {
		const url = `${getApiBase('notifications', 'incidents')}/client-report`;
		return httpClient.post<ClientIncidentReportResponse>(url, input);
	},
};
