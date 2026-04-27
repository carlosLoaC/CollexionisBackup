import { getGovernanceServiceUrl } from '@/utils/server-env';
import { createProxyHandler } from '@/utils/createProxy';

export const runtime = 'nodejs';
// Cold-start tolerant: Render free-tier upstreams can take 30–90s on first hit.
export const maxDuration = 30;

const proxy = createProxyHandler({
  getBaseUrl: getGovernanceServiceUrl,
  unavailableError: 'Governance service unavailable',
  apiPathPrefix: 'governance',
});

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
