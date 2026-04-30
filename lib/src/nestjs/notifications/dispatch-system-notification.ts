import { NotificationType } from '../../enums';

export type DispatchSystemNotificationPayload = {
  recipientIds: string[];
  type: NotificationType;
  title: string;
  body?: string;
  actionUrl?: string;
  suggestionId?: string;
  sendPush?: boolean;
  pushData?: Record<string, unknown>;
};

export type DispatchSystemNotificationOptions = {
  notificationsBaseUrl?: string;
  systemApiKey?: string;
  timeoutMs?: number;
  maxAttempts?: number;
  initialBackoffMs?: number;
  maxBackoffMs?: number;
  logger?: {
    warn: (message: string) => void;
    error?: (message: string) => void;
  };
};

export type DispatchSystemNotificationResult = {
  ok: boolean;
  statusCode?: number;
  attempts: number;
  error?: string;
};

// Render free-tier cold-start safe (~60s wake + buffer). Override only for fail-fast paths.
const DEFAULT_TIMEOUT_MS = 90_000;
const DEFAULT_MAX_ATTEMPTS = 3;
const DEFAULT_INITIAL_BACKOFF_MS = 1_000;
const DEFAULT_MAX_BACKOFF_MS = 8_000;

function sanitizeBaseUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

function shouldRetry(statusCode?: number): boolean {
  if (!statusCode) return true;
  return statusCode === 408 || statusCode === 429 || statusCode >= 500;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function jitter(base: number): number {
  const spread = Math.max(1, Math.floor(base * 0.2));
  const offset = Math.floor(Math.random() * (spread * 2 + 1)) - spread;
  return Math.max(1, base + offset);
}

async function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error(`notification dispatch timeout (${timeoutMs}ms)`)), timeoutMs);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

export async function dispatchSystemNotification(
  payload: DispatchSystemNotificationPayload,
  options: DispatchSystemNotificationOptions = {},
): Promise<DispatchSystemNotificationResult> {
  const recipientIds = Array.from(new Set((payload.recipientIds || []).filter(Boolean)));
  if (!recipientIds.length) {
    return { ok: true, attempts: 0 };
  }

  const notificationsBaseUrl = sanitizeBaseUrl(
    options.notificationsBaseUrl || process.env.NOTIFICATIONS_API_URL || 'http://localhost:3010',
  );
  const systemApiKey = options.systemApiKey ?? process.env.SYSTEM_API_KEY ?? '';
  const timeoutMs = Math.max(500, options.timeoutMs || DEFAULT_TIMEOUT_MS);
  const maxAttempts = Math.max(1, options.maxAttempts || DEFAULT_MAX_ATTEMPTS);
  const initialBackoffMs = Math.max(50, options.initialBackoffMs || DEFAULT_INITIAL_BACKOFF_MS);
  const maxBackoffMs = Math.max(initialBackoffMs, options.maxBackoffMs || DEFAULT_MAX_BACKOFF_MS);

  let lastStatusCode: number | undefined;
  let lastError = '';

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    try {
      const response = await withTimeout(
        fetch(`${notificationsBaseUrl}/api/notifications/internal/dispatch`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            ...(systemApiKey ? { 'x-system-key': systemApiKey } : {}),
          },
          body: JSON.stringify({
            recipientIds,
            type: payload.type,
            title: payload.title,
            body: payload.body,
            actionUrl: payload.actionUrl,
            suggestionId: payload.suggestionId,
            sendPush: payload.sendPush ?? true,
            pushData: payload.pushData,
          }),
        }),
        timeoutMs,
      );

      lastStatusCode = response.status;
      if (response.ok) {
        return { ok: true, statusCode: response.status, attempts: attempt };
      }

      const bodyText = await response.text().catch(() => '');
      lastError = bodyText || `dispatch failed with status ${response.status}`;
      if (!shouldRetry(response.status)) {
        break;
      }
    } catch (error) {
      lastError = error instanceof Error ? error.message : String(error);
    }

    if (attempt < maxAttempts) {
      const exp = Math.min(maxBackoffMs, initialBackoffMs * 2 ** (attempt - 1));
      await sleep(jitter(exp));
    }
  }

  const failedMessage = `Notification dispatch failed after ${maxAttempts} attempt(s) type=${payload.type} status=${lastStatusCode || 'n/a'} error=${lastError || 'unknown'}`;
  if (options.logger?.warn) {
    options.logger.warn(failedMessage);
  }

  return {
    ok: false,
    statusCode: lastStatusCode,
    attempts: maxAttempts,
    error: lastError || failedMessage,
  };
}
