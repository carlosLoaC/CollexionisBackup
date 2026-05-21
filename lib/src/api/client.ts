/**
 * Cliente HTTP Base para Collexionis
 * Compartido entre web, mobile y services
 */

// URLs de los microservicios
export type ApiUrls = {
  ads: string;
  auth: string;
  billing: string;
  storage: string;
  profile: string;
  wiki: string;
  governance: string;
  search: string;
  inventory: string;
  trading: string;
  social: string;
  notifications: string;
  content: string;
  automatics: string;
};

type RuntimeGlobal = {
  __DEV__?: boolean;
  process?: {
    env?: Record<string, string | undefined>;
  };
  navigator?: {
    product?: string;
  };
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object';
}

function getErrorMessage(errorPayload: unknown, fallback: string): string {
  if (isRecord(errorPayload) && typeof errorPayload.message === 'string' && errorPayload.message.trim().length > 0) {
    return errorPayload.message;
  }
  if (isRecord(errorPayload) && Array.isArray(errorPayload.message)) {
    const joined = errorPayload.message
      .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
      .filter(Boolean)
      .join('; ');
    if (joined.length > 0) {
      return joined;
    }
  }
  if (isRecord(errorPayload) && typeof errorPayload.error === 'string' && errorPayload.error.trim().length > 0) {
    return errorPayload.error;
  }
  return fallback;
}

const runtimeGlobal = globalThis as RuntimeGlobal;
const env = runtimeGlobal.process?.env ?? {};
const globalDevFlag = runtimeGlobal.__DEV__;
const isReactNativeRuntime = runtimeGlobal.navigator?.product === 'ReactNative';
const isDevRuntime = typeof globalDevFlag === 'boolean' ? globalDevFlag : env.NODE_ENV === 'development';
const isProductionRuntime = isReactNativeRuntime ? !isDevRuntime : env.NODE_ENV === 'production';
const isAuthDebugEnabled = env.EXPO_PUBLIC_AUTH_DEBUG === '1';
const RETRYABLE_STATUS_CODES = new Set([408, 425, 429, 500, 502, 503, 504]);
// Idempotent methods that are safe to retry automatically on transient failures.
const IDEMPOTENT_RETRY_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

const LOCAL_DEFAULT_URLS: ApiUrls = {
  ads: 'http://localhost:3014',
  auth: 'http://localhost:3000',
  billing: 'http://localhost:3013',
  storage: 'http://localhost:3001',
  profile: 'http://localhost:3003',
  wiki: 'http://localhost:3004',
  governance: 'http://localhost:3005',
  search: 'http://localhost:3006',
  inventory: 'http://localhost:3007',
  trading: 'http://localhost:3008',
  social: 'http://localhost:3009',
  notifications: 'http://localhost:3010',
  content: 'http://localhost:3011',
  automatics: 'http://localhost:3012',
};

const RENDER_DEFAULT_URLS: ApiUrls = {
  ads: 'https://collexionis-ads.onrender.com',
  auth: 'https://collexionis-auth-o3fg.onrender.com',
  billing: 'https://collexionis-billing.onrender.com',
  storage: 'https://collexionis-storage-lkdr.onrender.com',
  profile: 'https://collexionis-profile-dhor.onrender.com',
  wiki: 'https://collexionis-wiki-ees7.onrender.com',
  governance: 'https://collexionis-governance-fjwb.onrender.com',
  search: 'https://collexionis-search-nt79.onrender.com',
  inventory: 'https://collexionis-inventory-18vp.onrender.com',
  trading: 'https://collexionis-trading-qosb.onrender.com',
  social: 'https://collexionis-social-xsc9.onrender.com',
  notifications: 'https://collexionis-notifications-v55k.onrender.com',
  content: 'https://collexionis-content.onrender.com',
  automatics: 'https://collexionis-automatics-jckz.onrender.com',
};

const DEFAULT_URLS = isProductionRuntime ? RENDER_DEFAULT_URLS : LOCAL_DEFAULT_URLS;

function getDefaultTimeoutMs(): number {
  // Render free-tier cold-start takes ~60s to boot. We use 90s in production
  // to give a comfortable buffer. The first slow request will succeed instead
  // of timing out, avoiding a visible error for the user.
  const PROD_COLD_START_TIMEOUT_MS = 90_000;
  const fallback = isProductionRuntime ? PROD_COLD_START_TIMEOUT_MS : isReactNativeRuntime ? 15_000 : 30_000;
  const raw = Number(env.NEXT_PUBLIC_HTTP_TIMEOUT_MS || env.EXPO_PUBLIC_HTTP_TIMEOUT_MS || fallback);
  const resolved = Number.isFinite(raw) && raw > 0 ? raw : fallback;

  // In dev we prefer fast-fail over long blocking loaders.
  if (isDevRuntime) {
    return Math.min(resolved, 15_000);
  }

  return resolved;
}

function getDefaultRetryCount(method: string): number {
  if (isDevRuntime) {
    return 0;
  }

  const raw = Number(env.EXPO_PUBLIC_HTTP_RETRY_COUNT || env.NEXT_PUBLIC_HTTP_RETRY_COUNT);
  if (Number.isFinite(raw) && raw >= 0) {
    return Math.floor(raw);
  }

  // In production, retry idempotent requests to absorb Render free-tier cold-starts.
  // Mobile gets 2 retries (less reliable networks); web BFF gets 1 (stable environment).
  if (isProductionRuntime && IDEMPOTENT_RETRY_METHODS.has(method)) {
    return isReactNativeRuntime ? 2 : 1;
  }

  return 0;
}

function getRetryDelayMs(attemptIndex: number): number {
  const baseDelay = 900;
  const jitter = Math.floor(Math.random() * 220);
  return baseDelay * Math.pow(2, attemptIndex) + jitter;
}

function shouldRetryError(error: HttpError, method: string): boolean {
  if (!IDEMPOTENT_RETRY_METHODS.has(method)) return false;
  return RETRYABLE_STATUS_CODES.has(error.statusCode);
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export let API_URLS: ApiUrls = {
  ads: env.NEXT_PUBLIC_ADS_API || env.EXPO_PUBLIC_ADS_API || DEFAULT_URLS.ads,
  auth: env.NEXT_PUBLIC_AUTH_API || env.EXPO_PUBLIC_AUTH_API || DEFAULT_URLS.auth,
  billing: env.NEXT_PUBLIC_BILLING_API || env.EXPO_PUBLIC_BILLING_API || DEFAULT_URLS.billing,
  storage: env.NEXT_PUBLIC_STORAGE_API || env.EXPO_PUBLIC_STORAGE_API || DEFAULT_URLS.storage,
  profile: env.NEXT_PUBLIC_PROFILE_API || env.EXPO_PUBLIC_PROFILE_API || DEFAULT_URLS.profile,
  wiki: env.NEXT_PUBLIC_WIKI_API || env.EXPO_PUBLIC_WIKI_API || DEFAULT_URLS.wiki,
  governance: env.NEXT_PUBLIC_GOVERNANCE_API || env.EXPO_PUBLIC_GOVERNANCE_API || DEFAULT_URLS.governance,
  search: env.NEXT_PUBLIC_SEARCH_API || env.EXPO_PUBLIC_SEARCH_API || DEFAULT_URLS.search,
  inventory: env.NEXT_PUBLIC_INVENTORY_API || env.EXPO_PUBLIC_INVENTORY_API || DEFAULT_URLS.inventory,
  trading: env.NEXT_PUBLIC_TRADING_API || env.EXPO_PUBLIC_TRADING_API || DEFAULT_URLS.trading,
  social: env.NEXT_PUBLIC_SOCIAL_API || env.EXPO_PUBLIC_SOCIAL_API || DEFAULT_URLS.social,
  notifications: env.NEXT_PUBLIC_NOTIFICATIONS_API || env.EXPO_PUBLIC_NOTIFICATIONS_API || DEFAULT_URLS.notifications,
  content: env.NEXT_PUBLIC_CONTENT_API || env.EXPO_PUBLIC_CONTENT_API || DEFAULT_URLS.content,
  automatics: env.NEXT_PUBLIC_AUTOMATICS_API || env.EXPO_PUBLIC_AUTOMATICS_API || DEFAULT_URLS.automatics,
};

export function setApiUrls(overrides: Partial<ApiUrls>) {
  API_URLS = {
    ...API_URLS,
    ...overrides,
  };
}

function trimTrailingSlash(value: string): string {
  return value.replace(/\/+$/, '');
}

function joinUrl(base: string, path: string): string {
  const b = trimTrailingSlash(base);
  const p = path.replace(/^\/+/, '');
  return `${b}/${p}`;
}

/**
 * Returns a base URL suitable for calling a service either:
 * - Directly (mobile/services): API_URLS.<service> = "http://host:port" => "http://host:port/api[/namespace]"
 * - Through Next.js BFF (web): API_URLS.<service> = "/api/<service>" => "/api/<service>" (no extra /api added)
 */
export function getApiBase(service: keyof ApiUrls, namespace?: string): string {
  const raw = String(API_URLS[service] || '');
  const normalized = trimTrailingSlash(raw);

  // Relative bases are assumed to already be BFF roots (e.g. /api/inventory)
  if (normalized.startsWith('/')) {
    return normalized;
  }

  // If caller passes a full api base already (ends with /api or /api/<ns>), respect it.
  const lower = normalized.toLowerCase();
  if (namespace) {
    const ns = namespace.toLowerCase();
    if (lower.endsWith(`/api/${ns}`)) return normalized;
    if (lower.endsWith('/api')) return joinUrl(normalized, namespace);
    return joinUrl(normalized, `api/${namespace}`);
  }

  if (lower.endsWith('/api')) return normalized;
  return joinUrl(normalized, 'api');
}

export interface ApiError {
  message: string;
  statusCode: number;
  error?: string;
}

type AuthTokenProvider = () => string | null | Promise<string | null>;
type ActorIdProvider = () => string | null | Promise<string | null>;

let authTokenProvider: AuthTokenProvider | null = null;
let actorIdProvider: ActorIdProvider | null = null;

export function setAuthTokenProvider(provider: AuthTokenProvider) {
  authTokenProvider = provider;
}

export function setActorIdProvider(provider: ActorIdProvider) {
  actorIdProvider = provider;
}

export class HttpError extends Error {
  public statusCode: number;
  public data?: unknown;

  constructor(statusCode: number, message: string, data?: unknown) {
    super(message);
    this.name = 'HttpError';
    this.statusCode = statusCode;
    this.data = data;
  }
}

/**
 * Cliente HTTP base con manejo de errores estandarizado
 */
// In-flight GET coalescer. See `httpClient.get` for the policy. Module-level
// so every consumer (every API surface in lib/src/api/*) shares the same
// dedup map without coordination.
const inflightGets = new Map<string, Promise<unknown>>();

// TTL response cache for opt-in GETs. Module-level (process-wide) so all
// API surfaces share it. Only entries explicitly opted-in via
// `httpClient.get(url, opts, { cacheTtlMs })` populate this map. Mutations
// are responsible for invalidating their related keys via
// `httpClient.invalidateCache(...)`. Plan Maestro 2026 §3.4 — esta es la
// palanca #1 para minimizar horas-CPU en Render free.
type CacheEntry<T = unknown> = {
  expiresAt: number;
  value: T;
};
const responseCache = new Map<string, CacheEntry>();

// Optional cache controls layered on top of standard fetch options.
export type GetCacheOptions = {
  /** Cache the response for this many ms. Omit/0 = no cache. */
  cacheTtlMs?: number;
};
export type MutationCacheOptions = {
  /**
   * After the mutation succeeds, invalidate cache entries whose URL matches
   * any of these. String = exact URL OR substring match (we use substring
   * because URLs typically embed paths/ids). Array = OR of substrings.
   * Function = full predicate over each cached URL.
   */
  invalidate?: string | string[] | ((url: string) => boolean);
};

function purgeCache(predicate: string | string[] | ((url: string) => boolean)): void {
  if (responseCache.size === 0) return;
  if (typeof predicate === 'function') {
    for (const key of Array.from(responseCache.keys())) {
      if (predicate(key)) responseCache.delete(key);
    }
    return;
  }
  const needles = Array.isArray(predicate) ? predicate : [predicate];
  for (const key of Array.from(responseCache.keys())) {
    if (needles.some((needle) => key.includes(needle))) {
      responseCache.delete(key);
    }
  }
}

export const httpClient = {
  /**
   * Realizar una petición HTTP
   */
  async request<T>(url: string, options?: RequestInit): Promise<T> {
    const method = String(options?.method || 'GET').toUpperCase();
    const maxRetries = getDefaultRetryCount(method);
    let attempt = 0;

    while (attempt <= maxRetries) {
      try {
        if (env.NODE_ENV === 'development') {
          // Log URLs in dev to verify env-derived endpoints on device.
          console.log(`[httpClient] ${method} ${url}`);
        }

        const token = authTokenProvider ? await authTokenProvider() : null;
        const actorId = actorIdProvider ? await actorIdProvider() : null;
        const baseHeaders = {
          'Content-Type': 'application/json',
          ...options?.headers,
        } as Record<string, string>;
        if (token && !baseHeaders.Authorization) {
          baseHeaders.Authorization = `Bearer ${token}`;
        }
        if (actorId && !baseHeaders['x-actor-id']) {
          baseHeaders['x-actor-id'] = actorId;
        }

        // Debug: Log headers in development, OR always log PATCH /inventory
        const shouldLogHeaders = isDevRuntime && isAuthDebugEnabled;
        const isInventoryPatch = method === 'PATCH' && url.includes('/inventory/');
        if (shouldLogHeaders || isInventoryPatch) {
          console.log('[httpClient:headers]', {
            url,
            method,
            hasAuth: !!baseHeaders.Authorization,
            hasActorId: !!baseHeaders['x-actor-id'],
            actorId: baseHeaders['x-actor-id'] || 'MISSING',
            tokenProviderExists: !!authTokenProvider,
            actorIdProviderExists: !!actorIdProvider,
          });
        }

        const timeoutMs = getDefaultTimeoutMs();
        const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
        const timeoutId = controller
          ? setTimeout(() => {
              controller.abort();
            }, timeoutMs)
          : null;

        // CRITICAL: Do NOT pass `cache: 'no-store'` to fetch().
        // On React Native, OkHttp implements that directive by appending
        // a cache-buster query parameter `_=<timestamp>` to every GET, which
        // breaks strict API contracts (Nest `forbidNonWhitelisted: true`).
        // Cache freshness is owned by React Query (staleTime/gcTime) at the
        // application layer, in line with the local-first consumption policy.
        const response = await fetch(url, {
          ...options,
          credentials: 'include',
          headers: baseHeaders,
          signal: controller?.signal ?? options?.signal,
        }).finally(() => {
          if (timeoutId) clearTimeout(timeoutId);
        });

        if (!response.ok) {
          const fallbackStatus = response.statusText?.trim() || `HTTP ${response.status}`;
          const errorData = await response.json().catch(() => ({ message: fallbackStatus }));
          const errorMessage = getErrorMessage(errorData, fallbackStatus);
          if (isAuthDebugEnabled) {
            console.log('[httpClient:debug] non-ok response', {
              url,
              method,
              status: response.status,
              message: errorMessage,
            });
          }
          throw new HttpError(response.status, errorMessage || 'Error en la petición', errorData);
        }

        if (response.status === 204) {
          return null as T;
        }

        const rawBody = await response.text();
        if (!rawBody) {
          return null as T;
        }

        try {
          return JSON.parse(rawBody) as T;
        } catch {
          return rawBody as T;
        }
      } catch (error) {
        const normalizedError =
          error instanceof HttpError
            ? error
            : error instanceof Error && (error.name === 'AbortError' || /aborted/i.test(error.message))
              ? new HttpError(408, 'Timeout en la petición')
              : new HttpError(500, error instanceof Error ? error.message : 'Error de red');

        if (isAuthDebugEnabled) {
          console.log('[httpClient:debug] request error', {
            url,
            method,
            status: normalizedError.statusCode,
            attempt,
            message: normalizedError.message,
          });
        }

        if (attempt >= maxRetries || !shouldRetryError(normalizedError, method)) {
          throw normalizedError;
        }

        const delayMs = getRetryDelayMs(attempt);
        await sleep(delayMs);
        attempt += 1;
      }
    }

    throw new HttpError(500, 'Error de red');
  },

  /**
   * GET request.
   *
   * In-flight coalescing: if an identical GET (same URL) is already in
   * flight, the second caller receives the SAME pending promise instead of
   * issuing a redundant network request. This single-handedly kills the
   * "abrir biblioteca → 3× /user-collections" class of duplicates that
   * happen when multiple components / hooks mount in the same render tick
   * and each schedules its own hydration before any of them have had time
   * to flip a `loading` flag.
   *
   * Scope: GET only. Mutating methods (POST/PUT/PATCH/DELETE) MUST never
   * coalesce — two consecutive PATCHes are two distinct user intents and
   * the server is the authority on ordering.
   *
   * Key: URL alone. We deliberately do NOT include actor/token in the key:
   *   - The auth providers are read inside `request()` per attempt, so
   *     changing actor mid-flight is already handled at the auth layer.
   *   - Including a header read here would force every GET into an extra
   *     async hop just to compute a cache key, defeating the purpose.
   *
   * The map is purged the moment the underlying request settles (success
   * or error), so back-to-back GETs to the same URL still execute in
   * sequence — only TRULY simultaneous calls share a promise.
   */
  get<T>(url: string, options?: RequestInit, cacheOptions?: GetCacheOptions): Promise<T> {
    // Cache hit: serve from memory if not expired. Skips coalescer too —
    // a cached response is the cheapest possible answer.
    const ttl = cacheOptions?.cacheTtlMs ?? 0;
    if (ttl > 0) {
      const cached = responseCache.get(url) as CacheEntry<T> | undefined;
      if (cached && cached.expiresAt > Date.now()) {
        return Promise.resolve(cached.value);
      }
    }

    const inflight = inflightGets.get(url) as Promise<T> | undefined;
    if (inflight) return inflight;
    const promise = this.request<T>(url, { ...options, method: 'GET' }).finally(() => {
      // Only clear if still the same promise — guards against a slow
      // settle racing a fresh fetch that already replaced it.
      if (inflightGets.get(url) === promise) {
        inflightGets.delete(url);
      }
    });
    if (ttl > 0) {
      // Store on success only. We don't cache rejected promises; let the
      // next call re-attempt naturally.
      promise
        .then((value) => {
          responseCache.set(url, { expiresAt: Date.now() + ttl, value });
        })
        .catch(() => {
          /* noop */
        });
    }
    inflightGets.set(url, promise as unknown as Promise<unknown>);
    return promise;
  },

  /**
   * Manually invalidate cached GET responses. Mutations should call this
   * with the URL substrings whose data they affect, so subsequent reads
   * re-fetch instead of reusing stale state.
   *
   * Examples:
   *   httpClient.invalidateCache('/api/inventory/user-collections');
   *   httpClient.invalidateCache(['/notifications', '/transactions']);
   *   httpClient.invalidateCache((url) => url.includes('/wishlist'));
   */
  invalidateCache(predicate: string | string[] | ((url: string) => boolean)): void {
    purgeCache(predicate);
  },

  /**
   * POST request
   */
  post<T>(url: string, data?: unknown, options?: RequestInit, cacheOptions?: MutationCacheOptions): Promise<T> {
    const promise = this.request<T>(url, {
      ...options,
      method: 'POST',
      body: data ? JSON.stringify(data) : undefined,
    });
    if (cacheOptions?.invalidate) {
      promise.then(() => purgeCache(cacheOptions.invalidate!)).catch(() => {});
    }
    return promise;
  },

  /**
   * PUT request
   */
  put<T>(url: string, data?: unknown, options?: RequestInit, cacheOptions?: MutationCacheOptions): Promise<T> {
    const promise = this.request<T>(url, {
      ...options,
      method: 'PUT',
      body: data ? JSON.stringify(data) : undefined,
    });
    if (cacheOptions?.invalidate) {
      promise.then(() => purgeCache(cacheOptions.invalidate!)).catch(() => {});
    }
    return promise;
  },

  /**
   * PATCH request
   */
  patch<T>(url: string, data?: unknown, options?: RequestInit, cacheOptions?: MutationCacheOptions): Promise<T> {
    const promise = this.request<T>(url, {
      ...options,
      method: 'PATCH',
      body: data ? JSON.stringify(data) : undefined,
    });
    if (cacheOptions?.invalidate) {
      promise.then(() => purgeCache(cacheOptions.invalidate!)).catch(() => {});
    }
    return promise;
  },

  /**
   * DELETE request
   */
  delete<T>(url: string, options?: RequestInit, cacheOptions?: MutationCacheOptions): Promise<T> {
    const promise = this.request<T>(url, { ...options, method: 'DELETE' });
    if (cacheOptions?.invalidate) {
      promise.then(() => purgeCache(cacheOptions.invalidate!)).catch(() => {});
    }
    return promise;
  },
};
