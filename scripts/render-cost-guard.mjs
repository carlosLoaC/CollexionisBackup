#!/usr/bin/env node
import process from 'node:process';

const console = globalThis.console;
const fetchFn = globalThis.fetch;
const API_BASE = 'https://api.render.com/v1';

const argv = process.argv.slice(2);
const hasFlag = (flag) => argv.includes(flag);
const readArg = (flag) => {
  const index = argv.findIndex((value) => value === flag);
  if (index === -1) return undefined;
  return argv[index + 1];
};

const prefix = readArg('--prefix') || 'collexionis-';
const apply = hasFlag('--apply');
const enforceFreePlan = hasFlag('--enforce-free-plan');
const onlyArg = readArg('--services');
const onlyServices = onlyArg
  ? new Set(onlyArg.split(',').map((item) => item.trim()).filter(Boolean))
  : null;

const token = process.env.RENDER_API_KEY;
if (!token) {
  console.error('Missing RENDER_API_KEY in environment.');
  process.exit(1);
}

if (typeof fetchFn !== 'function') {
  console.error('Global fetch is not available. Use Node.js 18+.');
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
    const text = await response.text();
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

function buildPatch() {
  const patch = {
    autoDeploy: 'no',
    serviceDetails: {
      pullRequestPreviewsEnabled: 'no',
      previews: { generation: 'off' },
    },
  };

  if (enforceFreePlan) {
    patch.serviceDetails.plan = 'free';
  }

  return patch;
}

async function main() {
  console.log(`Mode: ${apply ? 'APPLY' : 'DRY RUN'}`);
  console.log(`Prefix: ${prefix}`);
  console.log(`Enforce free plan: ${enforceFreePlan ? 'yes' : 'no (audit only)'}`);

  const rawServices = await renderRequest('/services');
  const services = normalizeServices(rawServices)
    .filter((service) => service.name.startsWith(prefix))
    .filter((service) => (onlyServices ? onlyServices.has(service.name.replace(prefix, '')) : true));

  if (services.length === 0) {
    console.log('No matching services found.');
    return;
  }

  const nonFree = [];

  for (const service of services) {
    const details = service.serviceDetails || {};
    const plan = details.plan || 'unknown';
    const previewsGeneration = details.previews?.generation || 'unknown';
    const previewsEnabled = details.pullRequestPreviewsEnabled || 'unknown';
    const autoDeploy = service.autoDeploy || 'unknown';

    if (plan !== 'free') nonFree.push({ name: service.name, plan });

    console.log(`\n=== ${service.name} (${service.id}) ===`);
    console.log(`plan=${plan} autoDeploy=${autoDeploy} previews.generation=${previewsGeneration} pullRequestPreviewsEnabled=${previewsEnabled}`);

    const patch = buildPatch();

    if (!apply) {
      console.log(`  [dry-run] PATCH /services/${service.id}`);
      console.log(`  [dry-run] payload=${JSON.stringify(patch)}`);
      continue;
    }

    try {
      await renderRequest(`/services/${service.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      console.log('  patched successfully');
    } catch (error) {
      console.log(`  patch failed: ${error.message}`);
    }
  }

  if (nonFree.length > 0) {
    console.log('\nServices not on free plan:');
    for (const entry of nonFree) {
      console.log(`- ${entry.name}: ${entry.plan}`);
    }
  } else {
    console.log('\nAll matching services are on free plan.');
  }
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
