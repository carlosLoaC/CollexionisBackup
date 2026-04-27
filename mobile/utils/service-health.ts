import { ApiUrls, getApiBase, httpClient } from '@collexionis/lib';

export type ServiceKey = keyof ApiUrls;

export type ServiceHealthRow = {
  service: ServiceKey;
  status: 'ok' | 'error';
  uptime?: number;
  heapUsed?: number;
  heapTotal?: number;
  error?: string;
};

export const API_SERVICES: ServiceKey[] = [
  'auth',
  'storage',
  'profile',
  'wiki',
  'governance',
  'search',
  'inventory',
  'trading',
  'social',
  'notifications',
];

function resolveHealthUrl(service: ServiceKey): string {
  const base = getApiBase(service);
  if (base.startsWith('/')) {
    return `${base}/health`;
  }

  return `${base.replace(/\/api$/, '')}/health`;
}

function toNumber(value: unknown): number | undefined {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

export async function fetchServiceHealth(service: ServiceKey): Promise<ServiceHealthRow> {
  const healthUrl = resolveHealthUrl(service);

  try {
    const payload = await httpClient.get<any>(healthUrl);
    const statusRaw = String(payload?.status || 'ok').toLowerCase();

    return {
      service,
      status: statusRaw.includes('ok') || statusRaw.includes('healthy') ? 'ok' : 'error',
      uptime: toNumber(payload?.uptime),
      heapUsed: toNumber(payload?.memoryUsage?.heapUsed),
      heapTotal: toNumber(payload?.memoryUsage?.heapTotal),
    };
  } catch (error) {
    return {
      service,
      status: 'error',
      error: error instanceof Error ? error.message : 'health check failed',
    };
  }
}

export async function fetchAllServicesHealth(): Promise<ServiceHealthRow[]> {
  const rows = await Promise.all(API_SERVICES.map((service) => fetchServiceHealth(service)));
  return rows;
}
