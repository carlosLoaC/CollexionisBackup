#!/usr/bin/env node
import process from 'node:process';

const logger = globalThis.console;
const fetchFn = globalThis.fetch;

const API_BASE = 'https://api.render.com/v1';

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

async function main() {
  const rows = await renderRequest('/registrycredentials');
  if (!Array.isArray(rows) || rows.length === 0) {
    logger.log('No registry credentials found.');
    return;
  }

  logger.log(`Registry credentials (${rows.length})`);
  for (const row of rows) {
    const id = String(row?.id || '').trim();
    const name = String(row?.name || '').trim();
    logger.log(`- ${name} (${id})`);
  }
}

main().catch((error) => {
  logger.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
