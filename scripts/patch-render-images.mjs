import { readFileSync } from 'node:fs';

// Load .env
for (const line of readFileSync('.env', 'utf8').split('\n')) {
  const m = line.match(/^([A-Z_][A-Z0-9_]*)=(.*)$/);
  if (m) process.env[m[1]] = m[2];
}

const t = process.env.RENDER_API_KEY;
const SHA_FULL = process.argv[2];
if (!SHA_FULL) { console.error('Usage: node patch-render.mjs <full-sha>'); process.exit(1); }

const services = await (
  await fetch('https://api.render.com/v1/services?limit=50', {
    headers: { Authorization: 'Bearer ' + t },
  })
).json();

const skip = new Set(['collexionis-auth', 'collexionis-ads']);
const targets = services.filter((s) => !skip.has(s.service.name));
console.log('Services to patch+deploy:', targets.length);

for (const s of targets) {
  const x = s.service;
  const name = x.name.replace('collexionis-', '');
  const newImg = `ghcr.io/collexionis/collexionis-${name}:${name}-${SHA_FULL}`;
  const r = await fetch(`https://api.render.com/v1/services/${x.id}`, {
    method: 'PATCH',
    headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' },
    body: JSON.stringify({ imagePath: newImg }),
  });
  const body = await r.text();
  console.log(`PATCH ${x.name.padEnd(28)} -> ${r.status} ${newImg}`);
  if (!r.ok) console.log('  body:', body.slice(0, 200));
}
