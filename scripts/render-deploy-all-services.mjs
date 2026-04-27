#!/usr/bin/env node
/**
 * Deploy all Collexionis microservices to Render (image-only mode).
 * For each service: docker build → push GHCR → PATCH Render → deploy → verify live.
 */
import { execSync } from 'child_process';
import { readFileSync } from 'fs';
import { fileURLToPath } from 'url';
import path from 'path';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Load .env
for (const l of readFileSync(path.join(ROOT, '.env'), 'utf8').split(/\r?\n/)) {
  if (!l || l.startsWith('#') || !l.includes('=')) continue;
  const i = l.indexOf('=');
  const k = l.slice(0, i).trim();
  const v = l.slice(i + 1).trim();
  if (!(k in process.env)) process.env[k] = v;
}

const RENDER_TOKEN = process.env.RENDER_API_KEY;
const OWNER_ID = 'tea-d6kj9lma2pns7390dcpg';
const REGISTRY_CRED = 'rgc-d7m5laok1i2s738v8u30';
const REGISTRY = 'ghcr.io/collexionis';
const BASE = 'https://api.render.com/v1';

const SERVICES = [
  { svc: 'ads',           id: 'srv-d7m5hvaqqhas73f69h0g' },
  { svc: 'automatics',    id: 'srv-d7m5i1cvikkc73fp6rfg' },
  { svc: 'billing',       id: 'srv-d7m5i23eo5us73eki7b0' },
  { svc: 'content',       id: 'srv-d7m5i2qpmmbs73bq5gkg' },
  { svc: 'email',         id: 'srv-d7m5i3jrjlhs739rrc7g' },
  { svc: 'governance',    id: 'srv-d7m5i4gk1i2s738v7cug' },
  { svc: 'inventory',     id: 'srv-d7m5i5apmmbs73bq5iqg' },
  { svc: 'notifications', id: 'srv-d7m5i6beo5us73eki91g' },
  { svc: 'profile',       id: 'srv-d7m5i777f7vs73f17230' },
  { svc: 'search',        id: 'srv-d7m5i8brjlhs739rrejg' },
  { svc: 'social',        id: 'srv-d7m5i90sfn5c73dc189g' },
  { svc: 'storage',       id: 'srv-d7m5iaf7f7vs73f1742g' },
  { svc: 'trading',       id: 'srv-d7m5ib0g4nts73afslvg' },
  { svc: 'wiki',          id: 'srv-d7m5ic3eo5us73ekibkg' },
];

const results = [];

function getDockerCommand() {
  // Allow explicit override for environments that require a wrapper.
  // Example: DOCKER_CMD="sudo -n docker"
  return (process.env.DOCKER_CMD || 'docker').trim();
}

function runDocker(args) {
  const dockerCmd = getDockerCommand();
  try {
    execSync(`${dockerCmd} ${args}`, { stdio: 'inherit' });
  } catch (error) {
    const hint = dockerCmd === 'docker'
      ? 'Docker command failed. If this user lacks Docker permissions, add it to the docker group or set DOCKER_CMD="sudo -n docker".'
      : `Docker command failed using DOCKER_CMD="${dockerCmd}".`;
    throw new Error(hint);
  }
}

async function req(path, init = {}) {
  const r = await fetch(BASE + path, {
    ...init,
    headers: {
      accept: 'application/json',
      ...(init.body ? { 'content-type': 'application/json' } : {}),
      authorization: `Bearer ${RENDER_TOKEN}`,
    },
  });
  const t = await r.text();
  let j;
  try { j = JSON.parse(t); } catch { j = t; }
  if (!r.ok) throw new Error(`${init.method || 'GET'} ${path} ${r.status} ${typeof j === 'string' ? j : JSON.stringify(j)}`);
  return j;
}

async function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

async function buildAndPush(svc) {
  const tag = `${svc}-${Date.now()}`;
  const image = `${REGISTRY}/collexionis-${svc}:${tag}`;
  console.log(`  [${svc}] Building image: ${image}`);
  runDocker(`build -f ${ROOT}/docker/render-service.Dockerfile --build-arg SERVICE_NAME=${svc} -t ${image} ${ROOT}`);
  console.log(`  [${svc}] Pushing…`);
  runDocker(`push ${image}`);
  console.log(`  [${svc}] Push OK: ${image}`);
  return image;
}

async function deployAndWait(svc, serviceId, imagePath) {
  console.log(`  [${svc}] PATCH service image…`);
  await req(`/services/${serviceId}`, {
    method: 'PATCH',
    body: JSON.stringify({ image: { ownerId: OWNER_ID, imagePath, registryCredentialId: REGISTRY_CRED } }),
  });

  console.log(`  [${svc}] Trigger deploy…`);
  await req(`/services/${serviceId}/deploys`, {
    method: 'POST',
    body: JSON.stringify({ clearCache: 'do_not_clear' }),
  });

  // Find deploy ID
  let deployId = '';
  for (let i = 0; i < 45; i++) {
    const l = await req(`/services/${serviceId}/deploys`);
    const arr = (Array.isArray(l) ? l : (Array.isArray(l?.deploys) ? l.deploys : [])).map(x => x.deploy || x);
    const match = arr.find(d => String(d?.image?.ref || '') === imagePath);
    if (match?.id) { deployId = match.id; break; }
    await sleep(2000);
  }
  if (!deployId) throw new Error(`[${svc}] deploy ID not found`);
  console.log(`  [${svc}] Deploy ID: ${deployId}`);

  const bad = new Set(['build_failed', 'update_failed', 'failed', 'canceled', 'cancelled', 'deactivated']);
  const ok = new Set(['live']);
  let final = '';
  for (let i = 0; i < 120; i++) {
    const d = await req(`/services/${serviceId}/deploys/${deployId}`);
    const st = String(d?.status || '').toLowerCase();
    process.stdout.write(`\r  [${svc}] status: ${st.padEnd(25)}`);
    final = st;
    if (ok.has(st)) { console.log(); break; }
    if (bad.has(st)) { console.log(); throw new Error(`[${svc}] deploy failed: ${st}`); }
    await sleep(5000);
  }
  return final;
}

async function smokeCheck(svc, serviceId) {
  const s = await req(`/services/${serviceId}`);
  const url = s?.serviceDetails?.url || '';
  if (!url) return { ok: false, msg: 'no URL' };
  try {
    const r = await fetch(`${url}/health`, { method: 'GET', signal: AbortSignal.timeout(20000) });
    const body = await r.text();
    return { ok: r.status < 400, status: r.status, body: body.slice(0, 200), url };
  } catch (e) {
    return { ok: false, msg: String(e), url };
  }
}

async function runOne({ svc, id }) {
  const start = Date.now();
  console.log(`\n${'='.repeat(60)}`);
  console.log(`[${svc.toUpperCase()}] Starting`);
  try {
    const imagePath = await buildAndPush(svc);
    const finalStatus = await deployAndWait(svc, id, imagePath);
    const smoke = await smokeCheck(svc, id);
    const elapsed = ((Date.now() - start) / 1000).toFixed(0);
    results.push({ svc, ok: finalStatus === 'live' && smoke.ok, status: finalStatus, smoke, elapsed });
    console.log(`[${svc.toUpperCase()}] DONE in ${elapsed}s — deploy:${finalStatus} health:${smoke.status || 'ERR'}`);
  } catch (e) {
    const elapsed = ((Date.now() - start) / 1000).toFixed(0);
    results.push({ svc, ok: false, error: String(e), elapsed });
    console.error(`[${svc.toUpperCase()}] FAILED in ${elapsed}s: ${e.message}`);
  }
}

// Run all in sequence
(async () => {
  const target = process.argv[2];
  if (target === '--help' || target === '-h') {
    console.log('Usage: node scripts/render-deploy-all-services.mjs [service-name]');
    console.log('If no service-name is provided, deploys all services in sequence.');
    console.log('Optional: set DOCKER_CMD, e.g. DOCKER_CMD="sudo -n docker".');
    process.exit(0);
  }
  const queue = target ? SERVICES.filter(s => s.svc === target) : SERVICES;
  if (queue.length === 0) {
    console.error(`Unknown service: ${target}`);
    process.exit(1);
  }
  for (const s of queue) await runOne(s);

  console.log('\n' + '='.repeat(60));
  console.log('FINAL REPORT');
  console.log('='.repeat(60));
  for (const r of results) {
    const mark = r.ok ? '✓' : '✗';
    const extra = r.error ? r.error : `deploy:${r.status} health:${r.smoke?.status}`;
    console.log(`${mark} ${r.svc.padEnd(15)} ${extra.slice(0, 120)} (${r.elapsed}s)`);
  }
  const failed = results.filter(r => !r.ok);
  if (failed.length) {
    console.log(`\n${failed.length} FAILED: ${failed.map(r => r.svc).join(', ')}`);
    process.exit(1);
  } else {
    console.log('\nAll services live!');
  }
})();
