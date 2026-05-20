// One-shot OAuth flow to obtain a refresh token with siteverification scope,
// then add the service account as Owner of the GSC property.
//
// Spawns a local HTTP listener on http://127.0.0.1:8765/callback to receive
// the authorization code. Requires the OAuth client to allow that redirect.
//
// Usage: node scripts/gsc-oauth-grant-sa.mjs

import http from 'node:http';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { exec } from 'node:child_process';

const repoRoot = resolve(new URL('.', import.meta.url).pathname, '..');

function loadEnv(path) {
  const txt = readFileSync(path, 'utf8');
  const env = {};
  for (const line of txt.split('\n')) {
    const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (m) env[m[1]] = m[2].trim();
  }
  return env;
}

const env = loadEnv(resolve(repoRoot, '.env.dictionary'));
const clientId = env.ID_CLIENTE;
const clientSecret = env.AUTHCODE_SECRET;
if (!clientId || !clientSecret) {
  console.error('Missing ID_CLIENTE or AUTHCODE_SECRET in .env.dictionary');
  process.exit(1);
}

const PORT = 8765;
const REDIRECT = `http://127.0.0.1:${PORT}/callback`;
const SA_EMAIL = 'collexionis-seo-bot@collexionis-play-prod.iam.gserviceaccount.com';
const SITE_ID = 'sc-domain:collexionis.com';
const SCOPES = [
  'https://www.googleapis.com/auth/siteverification',
  'https://www.googleapis.com/auth/webmasters',
  'https://www.googleapis.com/auth/indexing',
].join(' ');

const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth');
authUrl.searchParams.set('client_id', clientId);
authUrl.searchParams.set('redirect_uri', REDIRECT);
authUrl.searchParams.set('response_type', 'code');
authUrl.searchParams.set('scope', SCOPES);
authUrl.searchParams.set('access_type', 'offline');
authUrl.searchParams.set('prompt', 'consent');

console.log('\n=== STEP 1 ===');
console.log('Abrí este enlace en el navegador (sesión collexionis@gmail.com):\n');
console.log(authUrl.toString());
console.log('\nLuego autorizá. Te redirige a http://127.0.0.1:8765/callback ...\n');

// Try to open browser automatically (linux)
exec(`xdg-open "${authUrl.toString()}" >/dev/null 2>&1`);

const code = await new Promise((resolveCb, rejectCb) => {
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, `http://127.0.0.1:${PORT}`);
    if (url.pathname !== '/callback') {
      res.writeHead(404).end('not found');
      return;
    }
    const c = url.searchParams.get('code');
    const err = url.searchParams.get('error');
    if (err) {
      res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(`<h1>Error: ${err}</h1>`);
      server.close();
      rejectCb(new Error(err));
      return;
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    res.end('<h1>OK</h1><p>Volvé a la terminal. Esta ventana se puede cerrar.</p>');
    server.close();
    resolveCb(c);
  });
  server.on('error', rejectCb);
  server.listen(PORT, '127.0.0.1');
});

console.log('=== STEP 2 ===\nCode received. Exchanging for tokens...');

const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    code,
    client_id: clientId,
    client_secret: clientSecret,
    redirect_uri: REDIRECT,
    grant_type: 'authorization_code',
  }),
});
const tokJson = await tokRes.json();
if (!tokJson.access_token) {
  console.error('Token exchange failed:', tokJson);
  process.exit(1);
}
console.log('Scopes granted:', tokJson.scope);

// Persist refresh token (overwrites .env.dictionary line)
if (tokJson.refresh_token) {
  const envPath = resolve(repoRoot, '.env.dictionary');
  const txt = readFileSync(envPath, 'utf8');
  const updated = txt.replace(
    /^GOOGLE_REFRESH_TOKEN=.*$/m,
    `GOOGLE_REFRESH_TOKEN=${tokJson.refresh_token}`
  );
  writeFileSync(envPath, updated);
  console.log('Refresh token saved to .env.dictionary');
}

const access = tokJson.access_token;

console.log('\n=== STEP 3 ===\nFetching current owners of', SITE_ID);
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
console.log('Current owners:', resource.owners);

if (resource.owners?.includes(SA_EMAIL)) {
  console.log('SA already Owner. Skipping PUT.');
} else {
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
  console.log('\nPUT response:', putText);
}

console.log('\n=== DONE ===');
console.log('SA is now Owner of', SITE_ID);
console.log('Next: run `node scripts/gsc-test.mjs` to confirm via SA credentials.');
