import {
    getAuthServiceUrl,
    getGovernanceServiceUrl,
    getInventoryServiceUrl,
    getProfileServiceUrl,
    getSearchServiceUrl,
    getSocialServiceUrl,
    getStorageServiceUrl,
    getTradingServiceUrl,
    getWikiServiceUrl,
} from '@/utils/server-env';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

type HealthService = {
  name: string;
  baseUrl: string;
  apiPrefix?: string;
};

const TIMEOUT_MS = 5000;

function getSanitizedSystemKey(): string | null {
  const raw = process.env.SYSTEM_API_KEY;
  if (!raw) return null;
  const sanitized = raw.replace(/[\r\n]+/g, '').trim();
  return sanitized.length > 0 ? sanitized : null;
}

const SERVICES: HealthService[] = [
  { name: 'Auth', baseUrl: getAuthServiceUrl(), apiPrefix: 'auth' },
  { name: 'Profile', baseUrl: getProfileServiceUrl(), apiPrefix: 'profile' },
  { name: 'Wiki', baseUrl: getWikiServiceUrl(), apiPrefix: 'wiki' },
  { name: 'Governance', baseUrl: getGovernanceServiceUrl(), apiPrefix: 'governance' },
  { name: 'Inventory', baseUrl: getInventoryServiceUrl(), apiPrefix: 'inventory' },
  { name: 'Trading', baseUrl: getTradingServiceUrl(), apiPrefix: 'trading' },
  { name: 'Search', baseUrl: getSearchServiceUrl(), apiPrefix: 'search' },
  { name: 'Social', baseUrl: getSocialServiceUrl(), apiPrefix: 'social' },
  { name: 'Storage', baseUrl: getStorageServiceUrl(), apiPrefix: 'storage' },
];

function buildProbeUrls(service: HealthService): string[] {
  const paths = ['/health', '/api/health'];
  if (service.apiPrefix) {
    paths.push(`/api/${service.apiPrefix}/health`);
  }
  return paths.map((path) => `${service.baseUrl}${path}`);
}

async function probeService(service: HealthService) {
  const urls = buildProbeUrls(service);
  const systemKey = getSanitizedSystemKey();
  let lastError = 'Unknown error';

  for (const url of urls) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), TIMEOUT_MS);
      const response = await fetch(url, {
        method: 'GET',
        signal: controller.signal,
        headers: {
          Accept: 'application/json',
          ...(systemKey ? { 'x-system-key': systemKey } : {}),
        },
      }).finally(() => clearTimeout(timeoutId));

      let payload: any = null;
      try {
        payload = await response.clone().json();
      } catch {
        payload = null;
      }

      if (response.ok) {
        return {
          name: service.name,
          status: 'ok' as const,
          sourceUrl: url,
          httpStatus: response.status,
          uptime: Number(payload?.uptime || 0),
          memoryUsed: Number(payload?.memoryUsage?.heapUsed || payload?.heapUsed || 0),
          memoryTotal: Number(payload?.memoryUsage?.heapTotal || payload?.heapTotal || 0),
          raw: payload,
        };
      }

      lastError = `HTTP ${response.status}`;
    } catch (error) {
      lastError = error instanceof Error ? error.message : 'Request failed';
    }
  }

  return {
    name: service.name,
    status: 'error' as const,
    sourceUrl: urls[0],
    httpStatus: 0,
    uptime: 0,
    memoryUsed: 0,
    memoryTotal: 0,
    error: lastError,
  };
}

export async function GET() {
  const results = await Promise.all(SERVICES.map((service) => probeService(service)));
  const okCount = results.filter((entry) => entry.status === 'ok').length;

  return NextResponse.json({
    status: okCount === results.length ? 'ok' : 'partial',
    summary: {
      total: results.length,
      up: okCount,
      down: results.length - okCount,
    },
    services: results,
    checkedAt: new Date().toISOString(),
  });
}
