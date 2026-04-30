#!/usr/bin/env node
import process from 'node:process';

const logger = globalThis.console;
const fetchFn = globalThis.fetch;

const token = process.env.RENDER_API_KEY;
if (!token) {
  logger.error('Missing RENDER_API_KEY in environment.');
  process.exit(1);
}

const SERVICE_IDS = {
  ads: 'srv-d7m5hvaqqhas73f69h0g',
  auth: 'srv-d7m5i0jeo5us73eki6o0',
  automatics: 'srv-d7m5i1cvikkc73fp6rfg',
  billing: 'srv-d7m5i23eo5us73eki7b0',
  content: 'srv-d7m5i2qpmmbs73bq5gkg',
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

const rawServices = process.argv.slice(2).join(',').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
if (rawServices.length === 0) {
  logger.error('Usage: node scripts/render-resume-services.mjs <service[,service2,...]>');
  process.exit(1);
}

async function api(path, init = {}) {
  return fetchFn(`https://api.render.com/v1${path}`, {
    ...init,
    headers: {
      authorization: `Bearer ${token}`,
      'content-type': 'application/json',
      accept: 'application/json',
      ...(init.headers || {}),
    },
  });
}

async function getStatus(serviceId) {
  const res = await api(`/services/${serviceId}`);
  if (!res.ok) {
    return `error_${res.status}`;
  }
  const payload = await res.json().catch(() => ({}));
  return String(payload?.suspended || payload?.serviceDetails?.suspended || 'unknown').toLowerCase();
}

async function resume(service) {
  const id = SERVICE_IDS[service];
  if (!id) {
    logger.error(`Unknown service: ${service}`);
    return false;
  }
  const before = await getStatus(id);
  logger.log(`${service} (${id}): suspended=${before}`);
  if (before === 'not_suspended') {
    return true;
  }
  const res = await api(`/services/${id}/resume`, { method: 'POST' });
  if (!res.ok) {
    const body = await res.text().catch(() => '');
    logger.error(`${service}: resume failed (${res.status}) ${body}`);
    return false;
  }
  logger.log(`${service}: resume requested OK`);
  return true;
}

async function main() {
  const services = [...new Set(rawServices)];
  let allOk = true;
  for (const svc of services) {
    const ok = await resume(svc);
    if (!ok) allOk = false;
  }
  if (!allOk) process.exit(1);
  logger.log('\nAll resume requests completed.');
}

main().catch((err) => {
  logger.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
