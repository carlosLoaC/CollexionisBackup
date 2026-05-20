// List all verified web resources for the OAuth user.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const repoRoot = resolve(new URL('.', import.meta.url).pathname, '..');
const txt = readFileSync(resolve(repoRoot, '.env.dictionary'), 'utf8');
const env = {};
for (const line of txt.split('\n')) {
  const m = line.match(/^([A-Z0-9_]+)=(.*)$/);
  if (m) env[m[1]] = m[2].trim();
}

const tokRes = await fetch('https://oauth2.googleapis.com/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    client_id: env.ID_CLIENTE,
    client_secret: env.AUTHCODE_SECRET,
    refresh_token: env.GOOGLE_REFRESH_TOKEN,
    grant_type: 'refresh_token',
  }),
});
const tok = await tokRes.json();
if (!tok.access_token) {
  console.error(tok);
  process.exit(1);
}

const list = await fetch(
  'https://www.googleapis.com/siteVerification/v1/webResource',
  { headers: { Authorization: `Bearer ${tok.access_token}` } }
);
const data = await list.json();
console.log(JSON.stringify(data, null, 2));
