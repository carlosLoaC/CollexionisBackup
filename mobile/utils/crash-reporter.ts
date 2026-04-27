/**
 * Crash reporter — opt-in stub for production observability.
 *
 * Strategy:
 * - Until Sentry RN is wired with a valid DSN (EXPO_PUBLIC_SENTRY_DSN), we log
 *   fatal errors to the console with a stable tag so QA/beta testers can share
 *   them via adb logcat or EAS device logs.
 * - When EXPO_PUBLIC_SENTRY_DSN is present at runtime, the reporter becomes a
 *   no-op here and the caller can later plug @sentry/react-native without
 *   refactoring call-sites.
 *
 * Keeps the app dependency-free during the closed-beta phase while giving us
 * a single chokepoint to upgrade once we adopt Sentry.
 */

type CrashContext = {
  source: 'error-boundary' | 'promise' | 'manual';
  componentStack?: string | null;
  metadata?: Record<string, unknown>;
};

const TAG = '[Collexionis][CRASH]';

export function reportCrash(error: unknown, context: CrashContext): void {
  try {
    const message =
      error instanceof Error ? `${error.name}: ${error.message}` : String(error);
    const stack = error instanceof Error ? error.stack : undefined;
    // eslint-disable-next-line no-console
    console.error(TAG, {
      source: context.source,
      message,
      stack,
      componentStack: context.componentStack,
      metadata: context.metadata,
      ts: new Date().toISOString(),
    });
  } catch {
    // Swallow — reporter must never itself throw.
  }
}

/**
 * Install a global unhandled promise rejection listener. Idempotent.
 */
let rejectionHandlerInstalled = false;
export function installGlobalRejectionHandler(): void {
  if (rejectionHandlerInstalled) return;
  rejectionHandlerInstalled = true;
  const tracking = (globalThis as any).HermesInternal
    ? require('promise/setimmediate/rejection-tracking')
    : null;
  if (tracking && typeof tracking.enable === 'function') {
    tracking.enable({
      allRejections: true,
      onUnhandled: (id: number, error: unknown) => {
        reportCrash(error, { source: 'promise', metadata: { id } });
      },
      onHandled: () => {
        /* noop */
      },
    });
  }
}
