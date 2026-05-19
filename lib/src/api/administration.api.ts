import { getApiBase, httpClient } from './client';

const base = () => getApiBase('automatics', 'administration');

export type SystemSetting = {
	id: string;
	key: string;
	value: string;
	description: string | null;
	category: string | null;
	updatedBy: string | null;
	createdAt: string;
	updatedAt: string;
};

export type ListSystemSettingsQuery = {
	category?: string;
	keyPrefix?: string;
	search?: string;
	page?: number;
	limit?: number;
};

export type ListSystemSettingsResponse = {
	items: SystemSetting[];
	total: number;
	page: number;
	limit: number;
};

export type UpsertSystemSettingInput = {
	value: string;
	description?: string;
	category?: string;
	updatedBy?: string;
};

export type UpdateSystemSettingInput = Partial<UpsertSystemSettingInput>;

export const administrationApi = {
	async listSystemSettings(query: ListSystemSettingsQuery = {}): Promise<ListSystemSettingsResponse> {
		const params = new URLSearchParams();
		if (query.category) params.set('category', query.category);
		if (query.keyPrefix) params.set('keyPrefix', query.keyPrefix);
		if (query.search) params.set('search', query.search);
		if (Number.isFinite(query.page) && (query.page as number) > 0) {
			params.set('page', String(Math.trunc(query.page as number)));
		}
		if (Number.isFinite(query.limit) && (query.limit as number) > 0) {
			params.set('limit', String(Math.trunc(query.limit as number)));
		}
		const suffix = params.toString();
		return httpClient.get<ListSystemSettingsResponse>(
			`${base()}/system-settings${suffix ? `?${suffix}` : ''}`,
			{ credentials: 'include' },
		);
	},

	async getSystemSetting(key: string): Promise<SystemSetting> {
		return httpClient.get<SystemSetting>(`${base()}/system-settings/${encodeURIComponent(key)}`, {
			credentials: 'include',
		});
	},

	async upsertSystemSetting(key: string, input: UpsertSystemSettingInput): Promise<SystemSetting> {
		return httpClient.put<SystemSetting>(
			`${base()}/system-settings/${encodeURIComponent(key)}`,
			input,
			{ credentials: 'include' },
		);
	},

	async updateSystemSetting(key: string, input: UpdateSystemSettingInput): Promise<SystemSetting> {
		return httpClient.patch<SystemSetting>(
			`${base()}/system-settings/${encodeURIComponent(key)}`,
			input,
			{ credentials: 'include' },
		);
	},

	async deleteSystemSetting(key: string): Promise<{ deleted: boolean }> {
		return httpClient.delete<{ deleted: boolean }>(
			`${base()}/system-settings/${encodeURIComponent(key)}`,
			{ credentials: 'include' },
		);
	},
};
