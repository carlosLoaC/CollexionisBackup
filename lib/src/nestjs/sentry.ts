import * as Sentry from '@sentry/node';

const initializedServices = new Set<string>();

function resolveTracesSampleRate(): number {
  const raw = Number(process.env.SENTRY_TRACES_SAMPLE_RATE ?? 0.1);
  if (!Number.isFinite(raw)) return 0.1;
  if (raw < 0) return 0;
  if (raw > 1) return 1;
  return raw;
}

/**
 * Initializes Sentry for a backend service when SENTRY_DSN is present.
 * Returns true when observability is active.
 */
export function initSentryForService(serviceName: string): boolean {
  const dsn = String(process.env.SENTRY_DSN ?? '').trim();
  if (!dsn) {
    return false;
  }

  if (initializedServices.has(serviceName)) {
    return true;
  }

  Sentry.init({
    dsn,
    environment: process.env.SENTRY_ENVIRONMENT || process.env.NODE_ENV || 'development',
    release: process.env.SENTRY_RELEASE,
    tracesSampleRate: resolveTracesSampleRate(),
    initialScope: {
      tags: {
        service: serviceName,
      },
    },
  });

  initializedServices.add(serviceName);
  return true;
}
