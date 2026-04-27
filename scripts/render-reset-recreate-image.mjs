#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const console = globalThis.console;
const fetchFn = globalThis.fetch;

const API_BASE = 'https://api.render.com/v1';

const DEFAULT_SERVICES = [
  'ads',
  'auth',
  'automatics',
  'billing',
  'content',
  'email',
  'governance',
  'inventory',
  'notifications',
  'profile',
  'search',
  'social',
  'storage',
  'trading',
  'wiki',
];

const argv = process.argv.slice(2);
const hasFlag = (name) => argv.includes(name);
const readArg = (name) => {
  const i = argv.indexOf(name);
  if (i === -1) return '';
  return argv[i + 1] || '';
};

if (typeof fetchFn !== 'function') {
  console.error('Global fetch is not available. Use Node.js 18+ to run this script.');
  process.exit(1);
}

const token = process.env.RENDER_API_KEY;
if (!token) {
  console.error('Missing RENDER_API_KEY in environment.');
  process.exit(1);
}

const ownerId = (readArg('--owner-id') || process.env.RENDER_OWNER_ID || '').trim();
const servicePrefix = (readArg('--prefix') || process.env.RENDER_SERVICE_PREFIX || 'collexionis-').trim();
const imageRegistry = (readArg('--registry') || process.env.RENDER_IMAGE_REGISTRY || 'ghcr.io/collexionis').trim().replace(/\/+$/, '');
const imageRepoPrefix = (readArg('--image-repo-prefix') || process.env.RENDER_IMAGE_REPO_PREFIX || 'collexionis').trim();
const imageTag = (readArg('--tag') || process.env.RENDER_IMAGE_TAG || 'latest').trim();
const singleImagePath = (readArg('--single-image-path') || process.env.RENDER_SINGLE_IMAGE_PATH || '').trim();
const region = (readArg('--region') || process.env.RENDER_REGION || 'oregon').trim();
const plan = (readArg('--plan') || process.env.RENDER_PLAN || 'free').trim();
const registryCredentialId = (readArg('--registry-credential-id') || process.env.RENDER_REGISTRY_CREDENTIAL_ID || '').trim();
const waitMs = Math.max(250, Number(readArg('--wait-ms') || process.env.RENDER_RESET_WAIT_MS || 1000));
const maxRetries = Math.max(1, Number(readArg('--max-retries') || process.env.RENDER_RESET_MAX_RETRIES || 8));
const dryRun = hasFlag('--dry-run');
const confirm = hasFlag('--yes');

const requestedServicesArg = readArg('--services');
const targetServices = requestedServicesArg
  ? [...new Set(requestedServicesArg.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))]
  : DEFAULT_SERVICES;

if (!ownerId) {
  console.error('Missing owner id. Pass --owner-id or set RENDER_OWNER_ID.');
  process.exit(1);
}

if (!confirm && !dryRun) {
  console.error('Refusing destructive operation without --yes.');
  process.exit(1);
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function redactEnvVars(envVars) {
  return (envVars || []).map((item) => ({ key: item?.envVar?.key || '' })).filter((item) => item.key);
}

function normalizeServiceList(rawList) {
  if (!Array.isArray(rawList)) return [];

  return rawList
    .map((item) => {
      if (item && typeof item === 'object') {
        if (item.id && item.name) return item;
        if (item.service && item.service.id && item.service.name) return item.service;
      }
      return null;
    })
    .filter(Boolean);
}

async function renderRequest(endpoint, init = {}, attempt = 1) {
  const response = await fetchFn(`${API_BASE}${endpoint}`, {
    ...init,
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  if (response.status === 429 && attempt < maxRetries) {
    const retryAfterSec = Number(response.headers.get('retry-after') || '0');
    const backoffMs = retryAfterSec > 0 ? retryAfterSec * 1000 : waitMs * Math.pow(2, attempt - 1);
    console.log(`429 rate limit on ${init.method || 'GET'} ${endpoint}; retry ${attempt}/${maxRetries - 1} after ${backoffMs}ms`);
    await sleep(backoffMs);
    return renderRequest(endpoint, init, attempt + 1);
  }

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Render API ${init.method || 'GET'} ${endpoint} failed (${response.status}): ${text}`);
  }

  if (response.status === 204) return null;

  const text = await response.text();
  if (!text || text.trim().length === 0) return null;

  try {
    return JSON.parse(text);
  } catch {
    return text;
  }
}

function buildImagePath(serviceName) {
  if (singleImagePath) return singleImagePath;
  return `${imageRegistry}/${imageRepoPrefix}-${serviceName}:${imageTag}`;
}

function buildCreatePayload(serviceName) {
  const image = {
    ownerId,
    imagePath: buildImagePath(serviceName),
    ...(registryCredentialId ? { registryCredentialId } : {}),
  };

  return {
    type: 'web_service',
    name: `${servicePrefix}${serviceName}`,
    ownerId,
    autoDeploy: 'no',
    serviceDetails: {
      runtime: 'image',
      plan,
      region,
      healthCheckPath: '/health',
    },
    image,
  };
}

async function fetchServiceEnvVars(serviceId) {
  const envRaw = await renderRequest(`/services/${serviceId}/env-vars`, { method: 'GET' });
  return Array.isArray(envRaw) ? envRaw : [];
}

function writeBackupFile(backup) {
  const backupDir = path.join(process.cwd(), '.render-backups');
  if (!fs.existsSync(backupDir)) {
    fs.mkdirSync(backupDir, { recursive: true });
  }
  const ts = new Date().toISOString().replace(/[.:]/g, '-');
  const filePath = path.join(backupDir, `render-reset-backup-${ts}.json`);
  fs.writeFileSync(filePath, JSON.stringify(backup, null, 2), 'utf8');
  return filePath;
}

async function upsertEnvVar(serviceId, key, value) {
  await renderRequest(`/services/${serviceId}/env-vars/${encodeURIComponent(key)}`, {
    method: 'PUT',
    body: JSON.stringify({ value }),
  });
}

async function main() {
  console.log(`Mode: ${dryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Target services (${targetServices.length}): ${targetServices.join(', ')}`);
  console.log(`Prefix: ${servicePrefix}`);
  console.log(`Owner: ${ownerId}`);
  if (singleImagePath) {
    console.log(`Image (fixed): ${singleImagePath}`);
  } else {
    console.log(`Image base: ${imageRegistry}/${imageRepoPrefix}-<service>:${imageTag}`);
  }

  const allRaw = await renderRequest('/services', { method: 'GET' });
  const allServices = normalizeServiceList(allRaw);
  const byName = new Map(allServices.map((service) => [service.name, service]));

  const existingPrefixed = allServices.filter((service) => String(service.name || '').startsWith(servicePrefix));

  const backup = {
    createdAt: new Date().toISOString(),
    ownerId,
    servicePrefix,
    targetServices,
    existingPrefixedServices: [],
  };

  console.log(`Existing prefixed services found: ${existingPrefixed.length}`);

  for (const service of existingPrefixed) {
    const envVars = await fetchServiceEnvVars(service.id);
    backup.existingPrefixedServices.push({
      id: service.id,
      name: service.name,
      type: service.type,
      serviceDetails: service.serviceDetails || null,
      envVars,
      envVarsRedacted: redactEnvVars(envVars),
    });
  }

  const backupPath = writeBackupFile(backup);
  console.log(`Backup saved: ${backupPath}`);

  if (dryRun) {
    console.log('Dry run complete (no delete/create executed).');
    return;
  }

  // Delete all currently prefixed services first to guarantee clean recreate.
  for (const service of existingPrefixed) {
    console.log(`Deleting ${service.name} (${service.id})`);
    await renderRequest(`/services/${service.id}`, { method: 'DELETE' });
  }

  const created = [];
  for (const serviceName of targetServices) {
    const payload = buildCreatePayload(serviceName);
    console.log(`Creating ${payload.name} -> ${payload.image.imagePath}`);
    const result = await renderRequest('/services', {
      method: 'POST',
      body: JSON.stringify(payload),
    });

    const createdService = result?.service || result;
    if (!createdService?.id) {
      throw new Error(`Creation succeeded but service id missing for ${payload.name}`);
    }

    created.push({
      name: payload.name,
      id: createdService.id,
      imagePath: payload.image.imagePath,
    });
  }

  const createdByName = new Map(created.map((item) => [item.name, item]));
  const previousByName = new Map(backup.existingPrefixedServices.map((item) => [item.name, item]));

  // Restore env vars for services that existed before reset.
  for (const [serviceName, createdService] of createdByName.entries()) {
    const prev = previousByName.get(serviceName);
    if (!prev) continue;

    const envVars = Array.isArray(prev.envVars) ? prev.envVars : [];
    console.log(`Restoring env vars: ${serviceName} (${envVars.length})`);

    for (const item of envVars) {
      const key = item?.envVar?.key;
      const value = item?.envVar?.value;
      if (!key || typeof value !== 'string') continue;
      await upsertEnvVar(createdService.id, key, value);
    }
  }

  // Verify runtime=image and expected imagePath.
  for (const service of created) {
    const data = await renderRequest(`/services/${service.id}`, { method: 'GET' });
    const runtime = String(data?.serviceDetails?.runtime || '').toLowerCase();
    const imagePath = String(data?.serviceDetails?.imagePath || data?.imagePath || '');
    const okRuntime = runtime === 'image';
    const okImage = imagePath.includes(`${imageRepoPrefix}-${service.name.slice(servicePrefix.length)}:`) || imagePath === service.imagePath;

    console.log(`Verify ${service.name}: runtime=${runtime || 'n/a'} imagePath=${imagePath || 'n/a'}`);

    if (!okRuntime) {
      throw new Error(`Verification failed for ${service.name}: runtime is not image`);
    }
    if (!okImage) {
      throw new Error(`Verification failed for ${service.name}: imagePath mismatch`);
    }
  }

  console.log('Reset and recreate completed successfully.');
  console.log(`Backup file: ${backupPath}`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
