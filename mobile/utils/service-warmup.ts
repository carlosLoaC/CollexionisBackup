/**
 * Warmup helper (opt-in only).
 *
 * Default policy is conservative: no background/ghost wake-up traffic.
 * If needed for specific environments, enable with:
 * EXPO_PUBLIC_ENABLE_SERVICE_WARMUP=1
 */

import { ApiUrls, warmupService } from '@collexionis/lib';

// Services needed to restore session and reach the initial shell.
const BASE_SERVICES: (keyof ApiUrls)[] = [
  'auth',
  'profile',
];

// Services typically needed only once an authenticated session is active.
const SIGNED_IN_SERVICES: (keyof ApiUrls)[] = [
  'inventory',
  'trading',
  'notifications',
];

// Minimum gap between successive warmup rounds.
const WARMUP_THROTTLE_MS = 5 * 60 * 1000; // 5 minutes

let lastBaseWarmupAtMs = 0;
let lastSignedInWarmupAtMs = 0;
const SERVICE_WARMUP_ENABLED = process.env.EXPO_PUBLIC_ENABLE_SERVICE_WARMUP === '1';

function warmupServices(services: (keyof ApiUrls)[]): void {
  for (const service of services) {
    // warmupService resolves to true/false — we discard the result intentionally.
    void warmupService(service);
  }
}

interface WarmupCriticalServicesOptions {
  includeSignedIn?: boolean;
}

/**
 * Fires /health pings to critical services in parallel (fire-and-forget).
 * Throttled: will be a no-op if called within WARMUP_THROTTLE_MS of the last call.
 *
 * Call this when the app comes to the foreground after a long idle period so
 * Render cold-starts happen in the background, before the user taps anything.
 */
export function warmupCriticalServices(options: WarmupCriticalServicesOptions = {}): void {
  if (!SERVICE_WARMUP_ENABLED) return;

  const now = Date.now();
  if (now - lastBaseWarmupAtMs >= WARMUP_THROTTLE_MS) {
    lastBaseWarmupAtMs = now;
    warmupServices(BASE_SERVICES);
  }

  if (!options.includeSignedIn) return;

  if (now - lastSignedInWarmupAtMs >= WARMUP_THROTTLE_MS) {
    lastSignedInWarmupAtMs = now;
    warmupServices(SIGNED_IN_SERVICES);
  }
}
