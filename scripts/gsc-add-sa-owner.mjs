// Adds a service account as Owner to an existing Site Verification web resource.
// Uses OAuth user credentials (refresh token) because Service Accounts cannot
// self-grant ownership.
//
// Required env in .env.dictionary:
//   ID_CLIENTE              -> OAuth Client ID
//   AUTHCODE_SECRET         -> OAuth Client Secret
//   GOOGLE_REFRESH_TOKEN    -> Refresh token with scope:
//                              https://www.googleapis.com/auth/siteverification
//
// Usage: node scripts/gsc-add-sa-owner.mjs

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

function loadEnv(path) {
  const txt = readFileSync(path, 'utf8');
  const env = {};
  for (const line of txt.split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

const repoRoot = resolve(new URL('.', import.meta.url).pathname, '..');
const env = loadEnv(resolve(repoRoot, '.env.dictionary'));

const clientId = env.ID_CLIENTE;
const clientSecret = env.AUTHCODE_SECRET;
const refreshToken = env.GOOGLE_REFRESH_TOKEN;

if (!clientId || !clientSecret || !refreshToken) {
  console.error('Missing OAuth credentials in .env.dictionary');
  process.exit(1);
}

const SA_EMAIL = process.argv[2] ||
  'collexionis-seo-bot@collexionis-play-prod.iam.gserviceaccount.com';
const SITE_ID = process.argv[3] || 'sc-domain:collexionis.com';

console.log('Target site:', SITE_ID);
console.log('SA email   :', SA_EMAIL);

// 1) Exchange refresh token for access token
const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  }),
});
const tokJson = await tokRes.json();
if (!tokJson.access_token) {
  console.error('Refresh token exchange failed:', tokJson);
  process.exit(1);
}
console.log('Access token OK. Granted scopes:', tokJson.scope || '(unknown)');

const access = tokJson.access_token;

// 2) Inspect scopes
const scopes = (tokJson.scope || '').split(/\s+/);
const required = 'https://www.googleapis.com/auth/siteverification';
if (!scopes.includes(required)) {
  console.error(`\nERROR: Refresh token lacks required scope:\n  ${required}`);
  console.error('Current scopes:', scopes);
  console.error('\nNeed a new refresh token authorising siteverification scope.');
  process.exit(2);
}

// 3) GET current web resource to read existing owners
const encodedId = encodeURIComponent(SITE_ID);
const getRes = await fetch(
  `https://www.googleapis.com/siteVerification/v1/webResource/${encodedId}`,
  { headers: { Authorization: `Bearer ${access}` } }
);
if (!getRes.ok) {
  console.error('GET webResource failed:', getRes.status, await getRes.text());
  process.exit(1);
}
const resource = await getRes.json();
console.log('\nCurrent owners:', resource.owners);

if (resource.owners?.includes(SA_EMAIL)) {
  console.log('SA already owner. Nothing to do.');
  process.exit(0);
}

// 4) PUT with merged owners list
const newOwners = Array.from(new Set([...(resource.owners || []), SA_EMAIL]));
const putRes = await fetch(
  `https://www.googleapis.com/siteVerification/v1/webResource/${encodedId}`,
  {
    method: 'PUT',
    headers: {
      Authorization: `Bearer ${access}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      id: resource.id,
      site: resource.site,
      owners: newOwners,
    }),
  }
);
const putText = await putRes.text();
if (!putRes.ok) {
  console.error('PUT failed:', putRes.status, putText);
  process.exit(1);
}
console.log('\nUpdated webResource:', putText);
console.log('\nDone. SA is now Owner of', SITE_ID);
