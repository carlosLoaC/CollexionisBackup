#!/usr/bin/env node
import { spawnSync } from 'node:child_process';
import process from 'node:process';

const logger = globalThis.console;
const fetchFn = globalThis.fetch;

const API_BASE = 'https://api.render.com/v1';
const SERVICE_PREFIX = process.env.RENDER_SERVICE_PREFIX || 'collexionis-';
const IMAGE_REPO_PREFIX = process.env.RENDER_IMAGE_REPO_PREFIX || 'collexionis';
const OWNER_ID = process.env.RENDER_OWNER_ID || 'tea-d6kj9lma2pns7390dcpg';

const SERVICE_IDS = {
  ads: process.env.RENDER_SERVICE_ID_ADS || 'srv-d7m5hvaqqhas73f69h0g',
  auth: 'srv-d7m5i0jeo5us73eki6o0',
  automatics: 'srv-d7m5i1cvikkc73fp6rfg',
  billing: process.env.RENDER_SERVICE_ID_BILLING || 'srv-d7m5i23eo5us73eki7b0',
  email: 'srv-d7m5i3jrjlhs739rrc7g',
  governance: 'srv-d7m5i4gk1i2s738v7cug',
  inventory: 'srv-d7m5i5apmmbs73bq5iqg',
  notifications: 'srv-d7m5i6beo5us73eki91g',
  profile: 'srv-d7m5i777f7vs73f17230',
  search: 'srv-d7m5i8brjlhs739rrejg',
  social: 'srv-d7m5i90sfn5c73dc189g',
  storage: 'srv-d7m5iaf7f7vs73f1742g',
  trading: 'srv-d7m5ib0g4nts73afslvg',
  wiki: 'srv-d7m5ic3eo5us73ekibkg',
};

const argv = process.argv.slice(2);
const hasFlag = (name) => argv.includes(name);
const readArg = (name) => {
  const i = argv.indexOf(name);
  if (i === -1) return '';
  return argv[i + 1] || '';
};

const rawServices = readArg('--services');
const registry = (readArg('--registry') || process.env.RENDER_IMAGE_REGISTRY || 'ghcr.io/collexionis').trim().replace(/\/+$/, '');
const tag = (readArg('--tag') || process.env.RENDER_IMAGE_TAG || '').trim();
const registryCredentialId = (
  readArg('--registry-credential-id') ||
  process.env.RENDER_REGISTRY_CREDENTIAL_ID ||
  'rgc-d7m5laok1i2s738v8u30'
).trim();
const dryRun = hasFlag('--dry-run');
const noPush = hasFlag('--no-push');
const noDeploy = hasFlag('--no-deploy');

if (typeof fetchFn !== 'function') {
  logger.error('Global fetch is not available. Use Node.js 18+ to run this script.');
  process.exit(1);
}

const token = process.env.RENDER_API_KEY;
if (!token && !noDeploy) {
  logger.error('Missing RENDER_API_KEY in environment.');
  process.exit(1);
}

if (!rawServices) {
  logger.error('Usage: node scripts/render-image-deploy-local.mjs --services auth,profile --registry ghcr.io/<org> [--tag <tag>] [--registry-credential-id <id>] [--dry-run] [--no-push] [--no-deploy]');
  process.exit(1);
}

if (!registry) {
  logger.error('Missing --registry (e.g. ghcr.io/your-org).');
  process.exit(1);
}

const requestedServices = [...new Set(rawServices.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean))];
for (const service of requestedServices) {
  if (!SERVICE_IDS[service]) {
    logger.error(`Unknown service or missing service id env: ${service}`);
    process.exit(1);
  }
}

function run(command, args, options = {}) {
  logger.log(`$ ${command} ${args.join(' ')}`);
  if (dryRun) return;

  const result = spawnSync(command, args, {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'inherit',
    ...options,
  });

  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
}

function hasDockerBuildx() {
  const result = spawnSync('docker', ['buildx', 'version'], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'pipe',
    encoding: 'utf8',
  });
  return result.status === 0;
}

function getGitTagFallback() {
  const result = spawnSync('git', ['rev-parse', '--short=12', 'HEAD'], {
    cwd: process.cwd(),
    env: process.env,
    stdio: 'pipe',
    encoding: 'utf8',
  });

  if (result.status !== 0) {
    return `local-${Date.now()}`;
  }

  return String(result.stdout || '').trim() || `local-${Date.now()}`;
}

function buildImageRepo(service) {
  return `${registry}/${IMAGE_REPO_PREFIX}-${service}`;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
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

async function waitDeployLive(serviceId, deployId) {
  const start = Date.now();
  const timeoutMs = Number(process.env.RENDER_DEPLOY_TIMEOUT_MS || 20 * 60 * 1000);
  const pollMs = Number(process.env.RENDER_DEPLOY_POLL_MS || 5000);
  const ok = new Set(['live']);
  const bad = new Set(['build_failed', 'update_failed', 'canceled', 'cancelled', 'failed', 'deactivated']);

  while (Date.now() - start < timeoutMs) {
    const payload = await renderRequest(`/services/${serviceId}/deploys/${deployId}`, { method: 'GET' });
    const status = String(payload?.status || '').toLowerCase();

    if (ok.has(status)) return;
    if (bad.has(status)) {
      throw new Error(`Deploy ${deployId} failed with status=${status}`);
    }

    logger.log(`  waiting deploy ${deployId}: status=${status || 'unknown'}`);
    await sleep(pollMs);
  }

  throw new Error(`Deploy ${deployId} timeout after ${Math.round(timeoutMs / 1000)}s`);
}

async function getServiceRuntimeInfo(serviceId) {
  const data = await renderRequest(`/services/${serviceId}`, { method: 'GET' });
  const runtime = String(data?.serviceDetails?.runtime || '').toLowerCase();
  const env = String(data?.env || '').toLowerCase();
  const imagePath = String(data?.serviceDetails?.imagePath || '').trim();
  return {
    name: String(data?.name || serviceId),
    runtime: runtime || env || 'unknown',
    imagePath,
  };
}

async function updateImageAndDeploy(service, imageRef) {
  const serviceId = SERVICE_IDS[service];
  if (!serviceId) {
    throw new Error(`${service}: missing Render service id`);
  }

  const runtimeInfo = await getServiceRuntimeInfo(serviceId);
  logger.log(`  current runtime: ${runtimeInfo.runtime}`);
  if (!runtimeInfo.imagePath) {
    logger.log('  current image: n/a (will set image via PATCH)');
  }

  if (!dryRun) {
    const patchBodies = [
      {
        image: {
          ownerId: OWNER_ID,
          imagePath: imageRef,
          ...(registryCredentialId ? { registryCredentialId } : {}),
        },
      },
      ...(registryCredentialId
        ? [
            {
              imagePath: imageRef,
              registryCredential: { id: registryCredentialId },
            },
            {
              imagePath: imageRef,
              registryCredentialId,
            },
          ]
        : []),
      {
        imagePath: imageRef,
      },
    ];

    let patched = false;
    let lastError = null;
    for (const patchBody of patchBodies) {
      try {
        await renderRequest(`/services/${serviceId}`, {
          method: 'PATCH',
          body: JSON.stringify(patchBody),
        });
        patched = true;
        break;
      } catch (error) {
        lastError = error;
      }
    }

    if (!patched) {
      throw lastError instanceof Error ? lastError : new Error(String(lastError));
    }
  }
  logger.log(`  image configured: ${service} -> ${imageRef}`);

  if (noDeploy) {
    logger.log(`  deploy skipped (--no-deploy): ${service}`);
    return;
  }

  let deployId = 'dry-run';
  if (!dryRun) {
    const payload = await renderRequest(`/services/${serviceId}/deploys`, {
      method: 'POST',
      body: JSON.stringify({ clearCache: 'do_not_clear' }),
    });
    deployId = String(payload?.id || '').trim();
    if (!deployId) throw new Error(`${service}: deploy id missing`);

    const effectiveRef = String(payload?.image?.ref || '').trim();
    if (effectiveRef && effectiveRef !== imageRef) {
      throw new Error(
        `${service}: deploy started with unexpected image ref (${effectiveRef}) instead of requested (${imageRef}). ` +
          'Check registryCredentialId/ownerId payload before retrying.',
      );
    }
  }

  logger.log(`  deploy triggered: ${service} deploy=${deployId}`);
  if (!dryRun) {
    await waitDeployLive(serviceId, deployId);
    logger.log(`  deploy live: ${service}`);
  }
}

async function main() {
  const effectiveTag = tag || getGitTagFallback();
  const canUseBuildx = hasDockerBuildx();

  run('docker', ['version']);
  if (!canUseBuildx) {
    logger.log('docker buildx not found; using docker build + docker push fallback.');
  }

  for (const service of requestedServices) {
    const imageRepo = buildImageRepo(service);
    const imageTagRef = `${imageRepo}:${effectiveTag}`;
    const imageLatestRef = `${imageRepo}:latest`;

    logger.log(`\n=== Service: ${service} ===`);
    logger.log(`  image(tag)   ${imageTagRef}`);
    logger.log(`  image(latest) ${imageLatestRef}`);

    if (canUseBuildx) {
      const buildArgs = [
        'buildx',
        'build',
        '--platform',
        'linux/amd64',
        '-f',
        'docker/render-service.Dockerfile',
        '--build-arg',
        `SERVICE_NAME=${service}`,
        '-t',
        imageTagRef,
        '-t',
        imageLatestRef,
        '.',
      ];

      if (!noPush) {
        buildArgs.splice(buildArgs.length - 1, 0, '--push');
      }

      run('docker', buildArgs);
    } else {
      run('docker', [
        'build',
        '--platform',
        'linux/amd64',
        '-f',
        'docker/render-service.Dockerfile',
        '--build-arg',
        `SERVICE_NAME=${service}`,
        '-t',
        imageTagRef,
        '-t',
        imageLatestRef,
        '.',
      ]);

      if (!noPush) {
        run('docker', ['push', imageTagRef]);
        run('docker', ['push', imageLatestRef]);
      }
    }

    if (noPush) {
      logger.log(`  push skipped (--no-push): ${service}`);
    }

    if (!noPush && !noDeploy) {
      await updateImageAndDeploy(service, imageTagRef);
    } else if (!noPush && noDeploy) {
      logger.log(`  deploy skipped (--no-deploy): ${service}`);
    }
  }

  logger.log('\nRender image deploy flow completed.');
  logger.log(`Service prefix in Render: ${SERVICE_PREFIX}`);
  if (!registryCredentialId) {
    logger.log('Tip: set RENDER_REGISTRY_CREDENTIAL_ID (or pass --registry-credential-id) when using private registries.');
  }
}

main().catch((error) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
