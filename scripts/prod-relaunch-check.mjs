#!/usr/bin/env node
import process from 'node:process';

const API_BASE = 'https://api.render.com/v1';
const WEB_BASE = process.env.COLLEXIONIS_WEB_URL || 'https://www.collexionis.com';
const SERVICE_PROBE_TIMEOUT_MS = Number(process.env.SERVICE_PROBE_TIMEOUT_MS || 30000);
const SERVICE_PROBE_RETRIES = Number(process.env.SERVICE_PROBE_RETRIES || 12);
const SERVICE_PROBE_RETRY_DELAY_MS = Number(process.env.SERVICE_PROBE_RETRY_DELAY_MS || 5000);

const SERVICE_MAP = [
  { name: 'ads', env: 'ADS_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_ADS_API' },
  { name: 'auth', env: 'AUTH_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_AUTH_API' },
  { name: 'automatics', env: 'AUTOMATICS_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_AUTOMATICS_API' },
  { name: 'billing', env: 'BILLING_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_BILLING_API' },
  { name: 'content', env: 'CONTENT_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_CONTENT_API' },
  { name: 'email', env: 'EMAIL_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_EMAIL_API' },
  { name: 'storage', env: 'STORAGE_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_STORAGE_API' },
  { name: 'profile', env: 'PROFILE_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_PROFILE_API' },
  { name: 'wiki', env: 'WIKI_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_WIKI_API' },
  { name: 'governance', env: 'GOVERNANCE_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_GOVERNANCE_API' },
  { name: 'search', env: 'SEARCH_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_SEARCH_API' },
  { name: 'inventory', env: 'INVENTORY_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_INVENTORY_API' },
  { name: 'trading', env: 'TRADING_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_TRADING_API' },
  { name: 'social', env: 'SOCIAL_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_SOCIAL_API' },
  { name: 'notifications', env: 'NOTIFICATIONS_SERVICE_URL', mobileEnv: 'EXPO_PUBLIC_NOTIFICATIONS_API' },
];

const DEFAULT_SERVICE_URLS = {
  ads: 'https://collexionis-ads.onrender.com',
  auth: 'https://collexionis-auth-o3fg.onrender.com',
  automatics: 'https://collexionis-automatics-jckz.onrender.com',
  billing: 'https://collexionis-billing.onrender.com',
  content: 'https://collexionis-content.onrender.com',
  email: 'https://collexionis-email-w6ly.onrender.com',
  storage: 'https://collexionis-storage-lkdr.onrender.com',
  profile: 'https://collexionis-profile-dhor.onrender.com',
  wiki: 'https://collexionis-wiki-ees7.onrender.com',
  governance: 'https://collexionis-governance-fjwb.onrender.com',
  search: 'https://collexionis-search-nt79.onrender.com',
  inventory: 'https://collexionis-inventory-18vp.onrender.com',
  trading: 'https://collexionis-trading-qosb.onrender.com',
  social: 'https://collexionis-social-xsc9.onrender.com',
  notifications: 'https://collexionis-notifications-v55k.onrender.com',
};

const args = process.argv.slice(2);
const hasFlag = (flag) => args.includes(flag);
const strictMode = hasFlag('--strict');
const skipWebChecks = hasFlag('--skip-web');

function parseListArg(name) {
  const prefix = `${name}=`;
  const raw = args.find((arg) => arg.startsWith(prefix));
  if (!raw) return [];
  return raw
    .slice(prefix.length)
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);
}

const onlyServices = new Set(parseListArg('--services'));

function timeoutSignal(ms) {
  if (typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function') {
    return AbortSignal.timeout(ms);
  }
  const controller = new AbortController();
  setTimeout(() => controller.abort(), ms).unref?.();
  return controller.signal;
}

async function requestText(url, init = {}) {
  try {
    const response = await fetch(url, {
      redirect: 'manual',
      ...init,
      signal: init.signal || timeoutSignal(SERVICE_PROBE_TIMEOUT_MS),
    });
    const text = await response.text().catch(() => '');
    return {
      ok: response.ok,
      status: response.status,
      url,
      headers: response.headers,
      text,
    };
  } catch (error) {
    return {
      ok: false,
      status: 0,
      url,
      headers: new Headers(),
      text: '',
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function probeServiceBase(baseUrl, serviceName) {
  const paths = ['/health', '/api/health'];

  for (let attempt = 1; attempt <= SERVICE_PROBE_RETRIES; attempt += 1) {
    let sawReachableResponse = false;

    for (const path of paths) {
      const res = await requestText(`${baseUrl}${path}`);
      if (res.ok) {
        return { status: 'up', probe: path, code: res.status };
      }

      if (res.status > 0) {
        sawReachableResponse = true;
      }

      // Any non-5xx response means service is reachable; endpoint may differ.
      if (res.status >= 100 && res.status < 500) {
        return { status: 'up', probe: path, code: res.status };
      }
    }

    if (sawReachableResponse) {
      // Reachable but still unstable on first path set, continue retry window.
      await sleep(SERVICE_PROBE_RETRY_DELAY_MS);
      continue;
    }

    // code=0 network/timeouts: wait for cold-start or transient network recovery.
    await sleep(SERVICE_PROBE_RETRY_DELAY_MS);
  }

  return { status: 'unknown', probe: 'n/a', code: 0 };
}

async function getRenderServices(token) {
  const response = await fetch(`${API_BASE}/services`, {
    headers: {
      accept: 'application/json',
      authorization: `Bearer ${token}`,
    },
    signal: timeoutSignal(15000),
  });

  if (!response.ok) {
    const body = await response.text().catch(() => '');
    throw new Error(`Render API /services failed (${response.status}): ${body}`);
  }

  const raw = await response.json();
  if (!Array.isArray(raw)) return [];

  return raw
    .map((item) => {
      const service = item?.service && item.service.id ? item.service : item;
      if (!service || !service.name) return null;
      const url =
        service?.serviceDetails?.url ||
        service?.url ||
        (service?.slug ? `https://${service.slug}.onrender.com` : null);
      return {
        name: String(service.name),
        id: String(service.id || ''),
        url: typeof url === 'string' ? url.replace(/\/+$/, '') : null,
      };
    })
    .filter(Boolean);
}

async function main() {
  let failedChecks = 0;

  console.log(`\n=== Collexionis Production Relaunch Check ===`);
  console.log(`WEB_BASE=${WEB_BASE}`);

  if (!skipWebChecks) {
    const seoChecks = [
      `${WEB_BASE}/robots.txt`,
      `${WEB_BASE}/sitemap.xml`,
      `${WEB_BASE}/images/cofre_collexionis.jpg`,
    ];

    console.log('\n[1/4] SEO/metadata endpoints');
    for (const url of seoChecks) {
      const result = await requestText(url, { method: 'GET' });
      const ok = result.ok;
      const state = ok ? 'OK' : 'FAIL';
      if (!ok) failedChecks += 1;
      console.log(`- ${state} ${result.status} ${url}`);
    }

    console.log('\n[2/4] Web BFF critical endpoints');
    const bffChecks = [
      `${WEB_BASE}/api/system-health`,
      `${WEB_BASE}/api/auth/individual/auth/context`,
      `${WEB_BASE}/api/auth/individual/auth/me`,
    ];
    for (const url of bffChecks) {
      const result = await requestText(url, { method: 'GET' });
      const ok = result.status >= 200 && result.status < 500;
      const state = ok ? 'OK' : 'FAIL';
      if (!ok) failedChecks += 1;
      console.log(`- ${state} ${result.status} ${url}`);
    }
  } else {
    console.log('\n[1/4] SEO/metadata endpoints');
    console.log('- SKIP (--skip-web)');
    console.log('\n[2/4] Web BFF critical endpoints');
    console.log('- SKIP (--skip-web)');
  }

  const renderToken = process.env.RENDER_API_KEY;
  let discoveredUrls = { ...DEFAULT_SERVICE_URLS };

  console.log('\n[3/4] Service URL discovery');
  if (!renderToken) {
    console.log('- RENDER_API_KEY no definido: usando URLs por defecto conocidas');
  } else {
    try {
      const services = await getRenderServices(renderToken);
      for (const svc of SERVICE_MAP) {
        const match = services.find((entry) => entry.name === `collexionis-${svc.name}`);
        if (match?.url) discoveredUrls[svc.name] = match.url;
      }
      console.log(`- Render API OK: ${services.length} servicios listados`);
    } catch (error) {
      console.log(`- Render API error: ${error instanceof Error ? error.message : String(error)}`);
    }
  }

  console.log('\n[4/4] Service health probes');
  const servicesToCheck = SERVICE_MAP.filter(
    (svc) => onlyServices.size === 0 || onlyServices.has(svc.name)
  );
  for (const svc of servicesToCheck) {
    const baseUrl = discoveredUrls[svc.name];
    const probe = await probeServiceBase(baseUrl, svc.name);
    if (probe.status !== 'up') failedChecks += 1;
    console.log(
      `- ${svc.name.padEnd(14)} ${probe.status.padEnd(7)} code=${String(probe.code).padEnd(3)} base=${baseUrl}`
    );
  }

  if (onlyServices.size > 0 && servicesToCheck.length === 0) {
    console.log('- WARNING: --services provided but none matched known services');
    failedChecks += 1;
  }

  if (hasFlag('--print-env')) {
    console.log('\n--- ENV for web (Vercel) ---');
    for (const svc of SERVICE_MAP) {
      console.log(`${svc.env}=${discoveredUrls[svc.name]}`);
    }

    console.log('\n--- ENV for mobile (EAS) ---');
    for (const svc of SERVICE_MAP) {
      console.log(`${svc.mobileEnv}=${discoveredUrls[svc.name]}`);
    }
  }

  if (strictMode && failedChecks > 0) {
    throw new Error(`Relaunch check failed (${failedChecks} checks in FAIL state).`);
  }

  console.log(`\nDone. Failed checks=${failedChecks}.`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
});
