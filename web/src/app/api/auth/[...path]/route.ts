import { getAuthServiceUrl } from '@/utils/server-env';
import { createProxyHandler } from '@/utils/createProxy';

export const runtime = 'nodejs';
// Cold-start tolerant: Render free-tier upstreams can take 30–60s on first hit.
// Email is now fire-and-forget in auth, so signUp should respond in < 10s once warm.
// Keep generous timeout for first cold-start hit.
export const maxDuration = 60;

const proxy = createProxyHandler({
  getBaseUrl: getAuthServiceUrl,
  unavailableError: 'Auth service unavailable',
  authCookieMode: true,
  upstreamTimeoutMs: 58000,
});

export const GET = proxy;
export const POST = proxy;
export const PUT = proxy;
export const PATCH = proxy;
export const DELETE = proxy;
