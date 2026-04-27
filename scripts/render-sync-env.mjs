#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const console = globalThis.console;
const fetchFn = globalThis.fetch;

const API_BASE = 'https://api.render.com/v1';

const SERVICE_DIRS = [
  'auth',
  'automatics',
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
  const index = argv.findIndex((value) => value === name);
  if (index === -1) return undefined;
  return argv[index + 1];
};

const requestedServicesArg = readArg('--services');
const servicePrefix = readArg('--prefix') || 'collexionis-';
const triggerDeploy = hasFlag('--deploy');
const clearCache = hasFlag('--clear-cache');
const dryRun = hasFlag('--dry-run');

const token = process.env.RENDER_API_KEY;
if (!token) {
  console.error('Missing RENDER_API_KEY in environment.');
  process.exit(1);
}

if (typeof fetchFn !== 'function') {
  console.error('Global fetch is not available. Use Node.js 18+ to run this script.');
  process.exit(1);
}

const selectedServices = requestedServicesArg
  ? [...new Set(requestedServicesArg.split(',').map((s) => s.trim()).filter(Boolean))]
  : SERVICE_DIRS;

for (const service of selectedServices) {
  if (!SERVICE_DIRS.includes(service)) {
    console.error(`Unsupported service: ${service}`);
    process.exit(1);
  }
}

function parseDotEnv(content) {
  const vars = [];
  const lines = content.split(/\r?\n/);

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;

    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;

    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();

    if (!/^[A-Za-z_][A-Za-z0-9_]*$/.test(key)) continue;

    if ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'"))) {
      value = value.slice(1, -1);
    }

    vars.push({ key, value });
  }

  return vars;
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
  const body = await response.text();
  if (!body || body.trim().length === 0) return null;
  return JSON.parse(body);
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

async function main() {
  console.log(`Sync mode: ${dryRun ? 'DRY RUN' : 'LIVE'}`);
  console.log(`Service prefix: ${servicePrefix}`);
  console.log(`Services: ${selectedServices.join(', ')}`);

  const allServicesRaw = await renderRequest('/services');
  const allServices = normalizeServiceList(allServicesRaw);

  if (allServices.length === 0) {
    throw new Error('No services found from Render API. Verify RENDER_API_KEY/workspace and service visibility.');
  }

  const byName = new Map(allServices.map((service) => [service.name, service]));

  for (const serviceName of selectedServices) {
    const renderName = `${servicePrefix}${serviceName}`;
    const renderService = byName.get(renderName);

    if (!renderService) {
      throw new Error(`Render service not found: ${renderName}`);
    }

    const envPath = path.join(process.cwd(), 'services', serviceName, '.env');
    const envDevPath = path.join(process.cwd(), 'services', serviceName, '.env.dev');

    let envSourcePath = null;
    let envVars = [];

    if (fs.existsSync(envPath)) {
      const envRaw = fs.readFileSync(envPath, 'utf8');
      envVars = parseDotEnv(envRaw);
      if (envVars.length > 0) {
        envSourcePath = envPath;
      }
    }

    if (envVars.length === 0 && fs.existsSync(envDevPath)) {
      const envDevRaw = fs.readFileSync(envDevPath, 'utf8');
      envVars = parseDotEnv(envDevRaw);
      if (envVars.length > 0) {
        envSourcePath = envDevPath;
      }
    }

    if (envVars.length === 0) {
      console.log(`- ${serviceName}: no usable vars in .env/.env.dev, skipping`);
      continue;
    }

    console.log(`\n=== ${serviceName} -> ${renderName} (${renderService.id}) ===`);
    console.log(`Source file: ${path.relative(process.cwd(), envSourcePath)}`);
    console.log(`Vars to upsert: ${envVars.length}`);

    for (const { key, value } of envVars) {
      if (dryRun) {
        console.log(`  [dry-run] PUT /services/${renderService.id}/env-vars/${key}`);
        continue;
      }

      await renderRequest(`/services/${renderService.id}/env-vars/${encodeURIComponent(key)}`, {
        method: 'PUT',
        body: JSON.stringify({ value }),
      });

      console.log(`  upserted ${key}`);
    }

    if (triggerDeploy) {
      if (dryRun) {
        console.log(`  [dry-run] POST /services/${renderService.id}/deploys`);
      } else {
        await renderRequest(`/services/${renderService.id}/deploys`, {
          method: 'POST',
          body: JSON.stringify({ clearCache: clearCache ? 'clear' : 'do_not_clear' }),
        });
        console.log('  deploy triggered');
      }
    }
  }

  console.log('\nDone.');
}

main().catch((error) => {
  console.error(error.message);
  process.exit(1);
});
