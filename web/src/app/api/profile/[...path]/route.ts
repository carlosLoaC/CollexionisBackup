import { getProfileServiceUrl } from '@/utils/server-env';
import { createProxyHandler } from '@/utils/createProxy';

export const runtime = 'nodejs';
// Cold-start tolerant: Render free-tier upstreams can take 30–90s on first hit.
export const maxDuration = 30;

const proxy = createProxyHandler({
  getBaseUrl: getProfileServiceUrl,
  unavailableError: 'Profile service unavailable',
  apiPathPrefix: 'profile',
});

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
