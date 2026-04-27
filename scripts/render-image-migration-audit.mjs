#!/usr/bin/env node
import process from 'node:process';

const logger = globalThis.console;
const fetchFn = globalThis.fetch;

const API_BASE = 'https://api.render.com/v1';
const PREFIX = process.env.RENDER_SERVICE_PREFIX || 'collexionis-';

if (typeof fetchFn !== 'function') {
  logger.error('Global fetch is not available. Use Node.js 18+ to run this script.');
  process.exit(1);
}

const token = process.env.RENDER_API_KEY;
if (!token) {
  logger.error('Missing RENDER_API_KEY in environment.');
  process.exit(1);
}

async function renderRequest(endpoint, init = {}) {
  const response = await fetchFn(`${API_BASE}${endpoint}`, {
    ...init,
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${token}`,
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(`Render API ${init.method || 'GET'} ${endpoint} failed (${response.status}): ${text}`);
  }

  if (response.status === 204) return null;
  return response.json();
}

function normalizeServices(raw) {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((entry) => {
      if (entry && typeof entry === 'object') {
        if (entry.id && entry.name) return entry;
        if (entry.service && entry.service.id && entry.service.name) return entry.service;
      }
      return null;
    })
    .filter(Boolean);
}

async function main() {
  const raw = await renderRequest('/services');
  const services = normalizeServices(raw)
    .filter((service) => service.name.startsWith(PREFIX))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));

  if (services.length === 0) {
    logger.log(`No services found with prefix '${PREFIX}'.`);
    return;
  }

  logger.log(`Render migration audit (${services.length} services)`);

  let dockerReady = 0;
  const needsMigration = [];

  for (const service of services) {
    const runtime = String(service?.serviceDetails?.runtime || '').toLowerCase();
    const env = String(service?.env || '').toLowerCase();
    const imagePath = String(service?.serviceDetails?.imagePath || '').trim();
    const name = String(service.name);
    const id = String(service.id);

    const isDockerRuntime = runtime.includes('docker') || env === 'docker' || imagePath.length > 0;
    if (isDockerRuntime) {
      dockerReady += 1;
      logger.log(`- READY     ${name} (${id}) runtime=${runtime || env || 'unknown'} image=${imagePath || 'n/a'}`);
      continue;
    }

    needsMigration.push({ name, id, runtime: runtime || env || 'unknown' });
    logger.log(`- MIGRATION ${name} (${id}) runtime=${runtime || env || 'unknown'} image=n/a`);
  }

  logger.log(`\nSummary: docker-ready=${dockerReady}, migration-needed=${needsMigration.length}`);

  if (needsMigration.length > 0) {
    logger.log('\nThese services must be switched to image-based runtime once (dashboard/API) before local image deploy can be fully zero-build on Render.');
  }
}

main().catch((error) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
