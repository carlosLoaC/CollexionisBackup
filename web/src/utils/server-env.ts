import 'server-only';

/**
 * Server-only configuration for the Next.js BFF (web/src/app/api/* route handlers).
 *
 * Why this file exists:
 * - It centralizes upstream service URLs (dev LAN IP:ports vs prod Render URLs).
 * - It enforces that production has explicit env vars.
 * - It keeps service hosts out of the browser (requests go through /api/*).
 */

function normalizeUrl(value: string): string {
  return value.replace(/\/+$/, '');
}

const PROD_DEFAULTS: Record<string, string> = {
  AUTH_SERVICE_URL: 'https://collexionis-auth-o3fg.onrender.com',
  STORAGE_SERVICE_URL: 'https://collexionis-storage-lkdr.onrender.com',
  PROFILE_SERVICE_URL: 'https://collexionis-profile-dhor.onrender.com',
  EMAIL_SERVICE_URL: 'https://collexionis-email-w6ly.onrender.com',
  WIKI_SERVICE_URL: 'https://collexionis-wiki-ees7.onrender.com',
  GOVERNANCE_SERVICE_URL: 'https://collexionis-governance-fjwb.onrender.com',
  SEARCH_SERVICE_URL: 'https://collexionis-search-nt79.onrender.com',
  INVENTORY_SERVICE_URL: 'https://collexionis-inventory-18vp.onrender.com',
  TRADING_SERVICE_URL: 'https://collexionis-trading-qosb.onrender.com',
  SOCIAL_SERVICE_URL: 'https://collexionis-social-xsc9.onrender.com',
  NOTIFICATIONS_SERVICE_URL: 'https://collexionis-notifications-v55k.onrender.com',
  AUTOMATICS_SERVICE_URL: 'https://collexionis-automatics-jckz.onrender.com',
};

function requireUrl(name: string, fallback: string): string {
  const isProduction = process.env.NODE_ENV === 'production';
  const raw = process.env[name];
  const value = typeof raw === 'string' ? raw.trim() : undefined;

  if (isProduction && !value) {
    // In Vercel/Prod, missing *_SERVICE_URL would prevent the BFF from proxying at all,
    // making it look like "Inventory never receives requests".
    // We default to the canonical Render URLs, while still allowing explicit overrides.
    const prodDefault = PROD_DEFAULTS[name];
    if (prodDefault) return normalizeUrl(prodDefault);
    throw new Error(`${name} is required in production`);
  }

  const resolved = value || fallback;
  if (!/^https?:\/\//i.test(resolved)) {
    throw new Error(`${name} must be an http(s) URL`);
  }
  return normalizeUrl(resolved);
}

function devFallback(port: number): string {
  // Use an IP (not localhost) to match the intended LAN setup in `.env.dev`.
  return `http://127.0.0.1:${port}`;
}

export function getAuthServiceUrl(): string {
  return requireUrl('AUTH_SERVICE_URL', devFallback(3000));
}

export function getStorageServiceUrl(): string {
  return requireUrl('STORAGE_SERVICE_URL', devFallback(3001));
}

export function getProfileServiceUrl(): string {
  // Local dev ports are defined by each service's `.env.dev`.
  // Profile uses 3003; Email uses 3002.
  return requireUrl('PROFILE_SERVICE_URL', devFallback(3003));
}

export function getEmailServiceUrl(): string {
  return requireUrl('EMAIL_SERVICE_URL', devFallback(3002));
}

export function getWikiServiceUrl(): string {
  return requireUrl('WIKI_SERVICE_URL', devFallback(3004));
}

export function getGovernanceServiceUrl(): string {
  return requireUrl('GOVERNANCE_SERVICE_URL', devFallback(3005));
}

export function getSearchServiceUrl(): string {
  return requireUrl('SEARCH_SERVICE_URL', devFallback(3006));
}

export function getInventoryServiceUrl(): string {
  return requireUrl('INVENTORY_SERVICE_URL', devFallback(3007));
}

export function getTradingServiceUrl(): string {
  return requireUrl('TRADING_SERVICE_URL', devFallback(3008));
}

export function getSocialServiceUrl(): string {
  return requireUrl('SOCIAL_SERVICE_URL', devFallback(3009));
}

export function getNotificationsServiceUrl(): string {
  return requireUrl('NOTIFICATIONS_SERVICE_URL', devFallback(3010));
}

export function getAutomaticsServiceUrl(): string {
  return requireUrl('AUTOMATICS_SERVICE_URL', devFallback(3012));
}
