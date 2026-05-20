// Uses the OAuth user refresh token (collexionis@gmail.com, verified Owner)
// to manage Search Console: list sites, submit sitemap, request indexing.
//
// Usage:
//   node scripts/gsc-ops.mjs list
//   node scripts/gsc-ops.mjs submit-sitemap
//   node scripts/gsc-ops.mjs reindex <url>
//   node scripts/gsc-ops.mjs reindex-core   (home + legal + auth + account-deletion)
//   node scripts/gsc-ops.mjs analytics      (last 28 days top queries)

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const repoRoot = resolve(new URL('.', import.meta.url).pathname, '..');
const env = {};
for (const line of readFileSync(resolve(repoRoot, '.env.dictionary'), 'utf8').split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const SITE = 'sc-domain:collexionis.com';
const SITEMAP_URL = 'https://www.collexionis.com/sitemap.xml';
const CORE_URLS = [
  'https://www.collexionis.com/',
  'https://www.collexionis.com/auth',
  'https://www.collexionis.com/legal/privacy',
  'https://www.collexionis.com/legal/terms',
  'https://www.collexionis.com/account-deletion',
];

async function token() {
  const r = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: env.ID_CLIENTE,
      client_secret: env.AUTHCODE_SECRET,
      refresh_token: env.GOOGLE_REFRESH_TOKEN,
      grant_type: 'refresh_token',
    }),
  });
  const j = await r.json();
  if (!j.access_token) throw new Error('Token exchange failed: ' + JSON.stringify(j));
  return j.access_token;
}

async function gApi(t, url, init = {}) {
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${t}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
      ...(init.headers || {}),
    },
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(`${res.status} ${res.statusText}: ${text}`);
  }
  return text ? JSON.parse(text) : {};
}

async function cmdList(t) {
  const data = await gApi(t, 'https://searchconsole.googleapis.com/webmasters/v3/sites');
  console.log(JSON.stringify(data, null, 2));
}

async function cmdSubmitSitemap(t) {
  const enc = encodeURIComponent(SITE);
  const sm = encodeURIComponent(SITEMAP_URL);
  await gApi(t, `https://searchconsole.googleapis.com/webmasters/v3/sites/${enc}/sitemaps/${sm}`, {
    method: 'PUT',
  });
  console.log('Sitemap submitted:', SITEMAP_URL);
  // List sitemaps state
  const list = await gApi(t, `https://searchconsole.googleapis.com/webmasters/v3/sites/${enc}/sitemaps`);
  console.log(JSON.stringify(list, null, 2));
}

async function cmdReindex(t, urls) {
  for (const u of urls) {
    try {
      const r = await gApi(t, 'https://indexing.googleapis.com/v3/urlNotifications:publish', {
        method: 'POST',
        body: JSON.stringify({ url: u, type: 'URL_UPDATED' }),
      });
      console.log('OK', u, '->', r.urlNotificationMetadata?.latestUpdate?.notifyTime || 'queued');
    } catch (e) {
      console.error('FAIL', u, '\n', e.message);
    }
  }
}

async function cmdAnalytics(t) {
  const enc = encodeURIComponent(SITE);
  const end = new Date().toISOString().slice(0, 10);
  const start = new Date(Date.now() - 28 * 86400e3).toISOString().slice(0, 10);
  const data = await gApi(t, `https://searchconsole.googleapis.com/webmasters/v3/sites/${enc}/searchAnalytics/query`, {
    method: 'POST',
    body: JSON.stringify({
      startDate: start,
      endDate: end,
      dimensions: ['query'],
      rowLimit: 25,
    }),
  });
  console.log(`Top queries ${start} -> ${end}`);
  if (!data.rows?.length) {
    console.log('(no data yet — property is too new or has no impressions)');
    return;
  }
  for (const r of data.rows) {
    console.log(`  ${r.keys[0].padEnd(40)}  impressions=${r.impressions}  clicks=${r.clicks}  ctr=${(r.ctr*100).toFixed(2)}%  pos=${r.position.toFixed(1)}`);
  }
}

const cmd = process.argv[2];
const t = await token();
switch (cmd) {
  case 'list': await cmdList(t); break;
  case 'submit-sitemap': await cmdSubmitSitemap(t); break;
  case 'reindex': await cmdReindex(t, [process.argv[3]]); break;
  case 'reindex-core': await cmdReindex(t, CORE_URLS); break;
  case 'analytics': await cmdAnalytics(t); break;
  default:
    console.error('Usage: node scripts/gsc-ops.mjs <list|submit-sitemap|reindex <url>|reindex-core|analytics>');
    process.exit(1);
}
