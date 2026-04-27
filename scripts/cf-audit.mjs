#!/usr/bin/env node
// Cloudflare zone audit + safe hardening for collexionis.com.
// Usage:
//   node scripts/cf-audit.mjs           (audit only)
//   node scripts/cf-audit.mjs --apply   (apply recommended changes)
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const APPLY = process.argv.includes('--apply');
const ROOT = resolve(new URL('..', import.meta.url).pathname);

// Load .env minimally
const env = Object.fromEntries(
  readFileSync(resolve(ROOT, '.env'), 'utf8')
    .split('\n')
    .filter((l) => l && !l.startsWith('#') && l.includes('='))
    .map((l) => {
      const i = l.indexOf('=');
      return [l.slice(0, i).trim(), l.slice(i + 1).trim().replace(/^"|"$/g, '')];
    }),
);

const TOKEN = env.CLOUDFLARE_API_TOKEN;
const ZONE = '36556d4478c2ddd4ae153d3f843cc8e5'; // collexionis.com
const DOMAIN = 'collexionis.com';

const headers = { Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' };

async function cf(path, opts = {}) {
  const r = await fetch(`https://api.cloudflare.com/client/v4${path}`, { headers, ...opts });
  const j = await r.json();
  if (!j.success) {
    console.error(`  ✗ ${path}`, JSON.stringify(j.errors));
    return null;
  }
  return j.result;
}

async function getSetting(id) {
  const r = await cf(`/zones/${ZONE}/settings/${id}`);
  return r?.value;
}

async function patchSetting(id, value) {
  if (!APPLY) return console.log(`  [dry] ${id} → ${JSON.stringify(value)}`);
  const r = await cf(`/zones/${ZONE}/settings/${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ value }),
  });
  console.log(r ? `  ✓ ${id} → ${JSON.stringify(value)}` : `  ✗ ${id} (failed)`);
}

console.log(`\n=== AUDIT ${DOMAIN} (apply=${APPLY}) ===\n`);

// 1. SSL/TLS hardening
console.log('-- SSL/TLS --');
const desired = {
  ssl: 'strict', // Full (Strict) — requires valid origin cert
  always_use_https: 'on',
  automatic_https_rewrites: 'on',
  min_tls_version: '1.2',
  tls_1_3: 'on',
  opportunistic_encryption: 'on',
  brotli: 'on',
  http3: 'on',
  '0rtt': 'on',
  early_hints: 'on',
  ipv6: 'on',
  websockets: 'on',
};
for (const [k, v] of Object.entries(desired)) {
  const cur = await getSetting(k);
  const ok = cur === v;
  console.log(`  ${ok ? '✓' : '⚠'} ${k}: ${cur} → ${v}`);
  if (!ok) await patchSetting(k, v);
}

// 2. HSTS
console.log('\n-- HSTS --');
const hsts = await cf(`/zones/${ZONE}/settings/security_header`);
console.log('  current:', JSON.stringify(hsts?.value?.strict_transport_security));
if (APPLY) {
  const r = await cf(`/zones/${ZONE}/settings/security_header`, {
    method: 'PATCH',
    body: JSON.stringify({
      value: {
        strict_transport_security: {
          enabled: true,
          max_age: 15552000, // 6 months — start conservative, can raise to 31536000 + preload
          include_subdomains: true,
          preload: false,
          nosniff: true,
        },
      },
    }),
  });
  console.log(r ? '  ✓ HSTS 6mo + includeSubDomains + nosniff' : '  ✗ HSTS failed');
} else {
  console.log('  [dry] would set: max_age=15552000, includeSubDomains=true, nosniff=true (preload=false initially)');
}

// 3. Security level / Bot Fight
console.log('\n-- Security --');
for (const [k, v] of Object.entries({
  security_level: 'medium',
  challenge_ttl: 1800,
  browser_check: 'on',
  hotlink_protection: 'off', // OG/social need to load images
})) {
  const cur = await getSetting(k);
  const ok = cur === v;
  console.log(`  ${ok ? '✓' : '⚠'} ${k}: ${cur} → ${v}`);
  if (!ok) await patchSetting(k, v);
}

// 4. DNS records audit
console.log('\n-- DNS --');
const dns = await cf(`/zones/${ZONE}/dns_records?per_page=100`);
if (dns) {
  for (const r of dns) {
    const proxy = r.proxied ? '🟧' : '⬜';
    console.log(`  ${proxy} ${r.type.padEnd(5)} ${r.name.padEnd(40)} ${r.content}`);
  }
}

// 5. Email Routing status
console.log('\n-- Email Routing --');
const er = await cf(`/zones/${ZONE}/email/routing`);
if (er) {
  console.log('  enabled:', er.enabled, '| status:', er.status, '| skip_wizard:', er.skip_wizard);
}
const erDns = await cf(`/zones/${ZONE}/email/routing/dns`);
if (erDns) {
  console.log('  required DNS records (MX/SPF/TXT):');
  for (const r of erDns) {
    console.log(`    ${r.type} ${r.name} → ${r.content} ${r.priority ? '[prio ' + r.priority + ']' : ''}`);
  }
}
const rules = await cf(`/zones/${ZONE}/email/routing/rules`);
if (rules) {
  console.log('  rules:');
  for (const rule of rules) {
    console.log(`    [${rule.enabled ? 'on' : 'off'}] ${JSON.stringify(rule.matchers)} → ${JSON.stringify(rule.actions)}`);
  }
}

// 6. DMARC TXT
console.log('\n-- DMARC --');
const dmarc = await cf(`/zones/${ZONE}/dns_records?type=TXT&name=_dmarc.${DOMAIN}`);
if (dmarc?.length) {
  for (const r of dmarc) console.log(`  ${r.name}: ${r.content}`);
} else {
  console.log('  ⚠ no _dmarc record found');
}

console.log('\n=== DONE ===\n');
