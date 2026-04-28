#!/usr/bin/env node
import process from 'node:process';

const logger = globalThis.console;
const fetchFn = globalThis.fetch;

if (typeof fetchFn !== 'function') {
  logger.error('Global fetch is not available. Use Node.js 18+ to run this script.');
  process.exit(1);
}

const token = process.env.RENDER_API_KEY;
if (!token) {
  logger.error('Missing RENDER_API_KEY in environment.');
  process.exit(1);
}

const SERVICE_IDS = {
  ads: process.env.RENDER_SERVICE_ID_ADS || '',
  auth: process.env.RENDER_SERVICE_ID_AUTH || 'srv-d7m5i0jeo5us73eki6o0',
  automatics: 'srv-d6km2j7kijhs73fm29tg',
  billing: process.env.RENDER_SERVICE_ID_BILLING || '',
  email: 'srv-d6km2j7kijhs73fm29u0',
  governance: 'srv-d6km2j7kijhs73fm29sg',
  inventory: 'srv-d6km2j7kijhs73fm29s0',
  notifications: 'srv-d6km2j7kijhs73fm2a1g',
  profile: 'srv-d6km2j7kijhs73fm2a10',
  search: 'srv-d6km2j7kijhs73fm29v0',
  social: 'srv-d6km2j7kijhs73fm29rg',
  storage: 'srv-d6km2j7kijhs73fm29vg',
  trading: 'srv-d6km2j7kijhs73fm29t0',
  wiki: 'srv-d6km2j7kijhs73fm2a00',
};

const SUCCESS_STATUSES = new Set(['live']);
const FAILURE_STATUSES = new Set([
  'build_failed',
  'update_failed',
  'canceled',
  'cancelled',
  'failed',
  'deactivated',
]);

const DEPLOY_POLL_MS = Number(process.env.RENDER_DEPLOY_POLL_MS || 5000);
const DEPLOY_TIMEOUT_MS = Number(process.env.RENDER_DEPLOY_TIMEOUT_MS || 20 * 60 * 1000);
const HEALTH_TIMEOUT_MS = Number(process.env.RENDER_HEALTH_TIMEOUT_MS || 3 * 60 * 1000);
const HEALTH_RETRY_MS = Number(process.env.RENDER_HEALTH_RETRY_MS || 5000);

const rawServices = process.argv
  .slice(2)
  .join(',')
  .split(',')
  .map((s) => s.trim().toLowerCase())
  .filter(Boolean);

if (rawServices.length === 0) {
  logger.error('Usage: node scripts/deploy-render-services-local.mjs <service[,service2,...]>');
  process.exit(1);
}

const services = [...new Set(rawServices)];
for (const service of services) {
  if (!SERVICE_IDS[service]) {
    logger.error(`Unknown service or missing service id env: ${service}`);
    process.exit(1);
  }
}

async function apiRequest(path, init = {}) {
  const response = await fetchFn(`https://api.render.com/v1${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json',
      ...(init.headers || {}),
    },
  });

  return response;
}

async function trigger(service) {
  const serviceId = SERVICE_IDS[service];
  const response = await apiRequest(`/services/${serviceId}/deploys`, {
    method: 'POST',
    body: JSON.stringify({ clearCache: 'do_not_clear' }),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`${service}: Render deploy failed (${response.status}) ${body}`);
  }

  const payload = await response.json().catch(() => ({}));
  const deployId = String(payload?.id || '').trim();
  if (!deployId) {
    throw new Error(`${service}: Deploy triggered but no deploy id returned by Render.`);
  }

  logger.log(`Render deploy triggered: ${service} (${serviceId}) deploy=${deployId}`);
  return { serviceId, deployId };
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function getDeployStatus(serviceId, deployId) {
  const response = await apiRequest(`/services/${serviceId}/deploys/${deployId}`, {
    method: 'GET',
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Render deploy status failed (${response.status}) ${body}`);
  }

  const payload = await response.json();
  return String(payload?.status || '').trim().toLowerCase();
}

async function waitForDeploySuccess(service, serviceId, deployId) {
  const start = Date.now();
  while (Date.now() - start < DEPLOY_TIMEOUT_MS) {
    const status = await getDeployStatus(serviceId, deployId);
    if (SUCCESS_STATUSES.has(status)) {
      logger.log(`${service}: deploy ${deployId} is ${status}`);
      return;
    }
    if (FAILURE_STATUSES.has(status)) {
      throw new Error(`${service}: deploy ${deployId} failed with status=${status}`);
    }
    logger.log(`${service}: waiting deploy ${deployId}, status=${status || 'unknown'}`);
    await sleep(DEPLOY_POLL_MS);
  }

  throw new Error(`${service}: deploy ${deployId} timeout after ${Math.round(DEPLOY_TIMEOUT_MS / 1000)}s`);
}

async function getServiceBaseUrl(serviceId) {
  const response = await apiRequest(`/services/${serviceId}`, {
    method: 'GET',
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Render service read failed (${response.status}) ${body}`);
  }

  const payload = await response.json().catch(() => ({}));
  const baseUrl =
    String(payload?.serviceDetails?.url || payload?.url || '').trim() ||
    (payload?.slug ? `https://${String(payload.slug).trim()}.onrender.com` : '');

  if (!baseUrl) {
    throw new Error(`Unable to resolve base URL for service ${serviceId} from Render API.`);
  }

  return baseUrl.replace(/\/+$/, '');
}

async function waitForHealth(service, baseUrl) {
  const healthUrl = `${baseUrl}/health`;
  const start = Date.now();

  while (Date.now() - start < HEALTH_TIMEOUT_MS) {
    const response = await fetchFn(healthUrl, {
      method: 'GET',
      headers: { accept: 'application/json,text/plain,*/*' },
    }).catch(() => null);

    if (response?.ok) {
      logger.log(`${service}: health check OK (${response.status}) ${healthUrl}`);
      return;
    }

    const code = response?.status ?? 0;
    logger.log(`${service}: waiting health (${code}) ${healthUrl}`);
    await sleep(HEALTH_RETRY_MS);
  }

  throw new Error(`${service}: health check timeout for ${healthUrl}`);
}

async function deployService(service) {
  const { serviceId, deployId } = await trigger(service);
  await waitForDeploySuccess(service, serviceId, deployId);
  const baseUrl = await getServiceBaseUrl(serviceId);
  await waitForHealth(service, baseUrl);
}

async function main() {
  for (const service of services) {
    logger.log(`\n=== Render deploy start: ${service} ===`);
    await deployService(service);
  }
  logger.log('\nRender deploy completed with healthy services.');
}

main().catch((error) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
