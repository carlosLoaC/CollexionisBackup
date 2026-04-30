import { HttpService } from '@nestjs/axios';
import { Inject, Injectable, Logger, OnModuleInit } from '@nestjs/common';
import type { AxiosError, AxiosRequestConfig, AxiosResponse, InternalAxiosRequestConfig } from 'axios';

import {
  DEFAULT_RESILIENT_HTTP_OPTIONS,
  RESILIENT_HTTP_OPTIONS,
  type ResilientHttpOptions,
} from './resilient-http.options';

const IDEMPOTENT_METHODS = new Set(['GET', 'HEAD', 'OPTIONS', 'PUT', 'DELETE']);
const RETRYABLE_NETWORK_CODES = new Set([
  'ECONNRESET',
  'ECONNREFUSED',
  'ECONNABORTED',
  'ETIMEDOUT',
  'ENETUNREACH',
  'EAI_AGAIN',
  'ERR_NETWORK',
  'ERR_BAD_RESPONSE',
]);

interface ResilientAxiosConfig extends InternalAxiosRequestConfig {
  /** Internal: number of attempts already performed for this request. */
  __resilientAttempt?: number;
  /** Internal: callers can opt-out of retry by setting this to true. */
  __resilientNoRetry?: boolean;
}

/**
 * Bootstraps axios interceptors on the shared `@nestjs/axios` HttpService
 * instance so every outbound HTTP call from the host service becomes
 * cold-start tolerant without touching call sites.
 *
 * Strategy ("tolerate, don't prevent"):
 *
 * 1. Per-attempt timeout (default 30s) is set as the axios baseline so
 *    a hung dyno does not block the event loop.
 *
 * 2. On retryable failure (network error, timeout, or 5xx for idempotent
 *    methods), the response interceptor re-issues the request with an
 *    exponential backoff (3s → 6s → 12s + jitter) up to `maxAttempts`
 *    total. Combined backoff easily absorbs a Render free-tier wake
 *    window (~60–90s) without surfacing failures to callers.
 *
 * 3. POST/PATCH/non-idempotent methods are retried ONLY on connection
 *    errors (where we know the server never received the request).
 *    They are NOT retried on 5xx by default to avoid duplicate writes —
 *    enable `retryNonIdempotentOn5xx` only when all POST endpoints use
 *    Idempotency-Key.
 *
 * 4. Optional `allowedHostPatterns` limits retry scope to internal
 *    services (e.g. `onrender.com`) so 3rd party APIs (Supabase, Stripe)
 *    keep their own SLOs.
 *
 * Call sites can opt out per-request:
 *   await httpService.post(url, body, { __resilientNoRetry: true } as any);
 */
@Injectable()
export class ResilientHttpInitializer implements OnModuleInit {
  private readonly logger: Logger;
  private readonly options: typeof DEFAULT_RESILIENT_HTTP_OPTIONS;

  constructor(
    private readonly http: HttpService,
    @Inject(RESILIENT_HTTP_OPTIONS) options: ResilientHttpOptions | undefined,
  ) {
    this.options = {
      ...DEFAULT_RESILIENT_HTTP_OPTIONS,
      ...(options ?? {}),
      loggerContext: options?.loggerContext ?? DEFAULT_RESILIENT_HTTP_OPTIONS.loggerContext,
    };
    this.logger = new Logger(this.options.loggerContext);
  }

  onModuleInit(): void {
    const axiosRef = this.http.axiosRef;

    // Apply baseline per-attempt timeout if the consumer didn't set one.
    if (!axiosRef.defaults.timeout || axiosRef.defaults.timeout <= 0) {
      axiosRef.defaults.timeout = this.options.perAttemptTimeoutMs;
    }

    // Stamp every outgoing request with attempt counter scaffolding so the
    // response interceptor can decide whether to retry.
    axiosRef.interceptors.request.use((config) => {
      const c = config as ResilientAxiosConfig;
      if (typeof c.__resilientAttempt !== 'number') {
        c.__resilientAttempt = 0;
      }
      // Ensure each attempt has at least the configured per-attempt timeout.
      if (!c.timeout || c.timeout <= 0) {
        c.timeout = this.options.perAttemptTimeoutMs;
      }
      return c;
    });

    axiosRef.interceptors.response.use(
      (response: AxiosResponse) => response,
      async (error: AxiosError) => this.handleError(error),
    );

    this.logger.log(
      `Resilient HTTP installed: maxAttempts=${this.options.maxAttempts} perAttemptTimeoutMs=${this.options.perAttemptTimeoutMs} baseDelayMs=${this.options.baseDelayMs}`,
    );
  }

  private async handleError(error: AxiosError): Promise<AxiosResponse> {
    const config = error.config as ResilientAxiosConfig | undefined;
    if (!config) throw error;
    if (config.__resilientNoRetry) throw error;

    const attempt = (config.__resilientAttempt ?? 0) + 1;
    const maxAttempts = this.options.maxAttempts;

    if (attempt >= maxAttempts) throw error;
    if (!this.shouldRetry(error, config)) throw error;

    config.__resilientAttempt = attempt;

    const delay = this.computeDelay(attempt);
    const url = this.describeRequest(config);
    const reason = this.describeError(error);

    this.logger.warn(
      `[retry ${attempt}/${maxAttempts}] ${url} failed (${reason}) — retrying in ${delay}ms`,
    );

    await sleep(delay);
    // Re-issue the request through the same axios instance so interceptors
    // remain consistent and headers/auth survive the retry.
    return this.http.axiosRef.request(config as AxiosRequestConfig);
  }

  private shouldRetry(error: AxiosError, config: ResilientAxiosConfig): boolean {
    if (!this.matchesAllowedHost(config)) return false;

    const method = String(config.method ?? 'get').toUpperCase();
    const isIdempotent = IDEMPOTENT_METHODS.has(method);

    // 1. No response received (connection refused, dns, abort, timeout).
    //    Safe to retry for ANY method — server never processed the request.
    if (!error.response) {
      const code = String(error.code ?? '');
      if (RETRYABLE_NETWORK_CODES.has(code)) return true;
      // Unknown network error with no response → still retry, this is the
      // textbook cold-start case (socket aborted before connect).
      return true;
    }

    // 2. 5xx response: retry only for idempotent methods unless explicitly
    //    opted in.
    const status = error.response.status;
    if (status >= 500 && status < 600) {
      if (isIdempotent) return true;
      return this.options.retryNonIdempotentOn5xx;
    }

    // 3. 429 Too Many Requests: retry — server is asking us to back off.
    if (status === 429) return true;

    return false;
  }

  private matchesAllowedHost(config: ResilientAxiosConfig): boolean {
    const patterns = this.options.allowedHostPatterns;
    if (!patterns || patterns.length === 0) return true;
    const url = this.resolveFullUrl(config);
    if (!url) return false;
    let host: string;
    try {
      host = new URL(url).host;
    } catch {
      return false;
    }
    return patterns.some((pattern) => host.includes(pattern));
  }

  private resolveFullUrl(config: ResilientAxiosConfig): string | null {
    const raw = config.url ?? '';
    if (!raw) return null;
    if (/^https?:\/\//i.test(raw)) return raw;
    const base = config.baseURL ?? '';
    if (!base) return null;
    return base.replace(/\/+$/, '') + '/' + raw.replace(/^\/+/, '');
  }

  private computeDelay(attempt: number): number {
    const exp = this.options.baseDelayMs * Math.pow(2, attempt - 1);
    const capped = Math.min(this.options.maxDelayMs, exp);
    const jitter = Math.floor(Math.random() * 400);
    return capped + jitter;
  }

  private describeError(error: AxiosError): string {
    if (error.response) return `status ${error.response.status}`;
    if (error.code) return error.code;
    return error.message || 'unknown error';
  }

  private describeRequest(config: ResilientAxiosConfig): string {
    const method = String(config.method ?? 'GET').toUpperCase();
    const url = this.resolveFullUrl(config) ?? config.url ?? '<unknown-url>';
    return `${method} ${url}`;
  }
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
