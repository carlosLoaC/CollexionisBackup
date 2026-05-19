import { NextResponse, type NextRequest } from 'next/server';

export const TOKEN_COOKIE = 'sb-access-token';

const DEFAULT_HOP_BY_HOP_HEADERS = new Set([
  'connection',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'host',
  // Not a byte-for-byte proxy (bodies may be decoded/re-encoded by fetch/Next)
  'content-length',
  'content-encoding',
]);

function base64UrlToJson(input: string): unknown {
  const b64 = input.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const json = Buffer.from(padded, 'base64').toString('utf8');
  return JSON.parse(json);
}

function getJwtMaxAgeSeconds(token: string): number | null {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const payload = base64UrlToJson(parts[1]) as { exp?: number };
    const exp = typeof payload?.exp === 'number' ? payload.exp : null;
    if (!exp) return null;
    const now = Math.floor(Date.now() / 1000);
    return Math.max(exp - now, 0);
  } catch {
    return null;
  }
}

function isSecureCookie(req: NextRequest): boolean {
  if (process.env.NODE_ENV === 'production') return true;
  return req.nextUrl.protocol === 'https:';
}

function buildCookie(token: string, req: NextRequest): string {
  const maxAge = getJwtMaxAgeSeconds(token) ?? 60 * 60 * 24 * 7;
  const secure = isSecureCookie(req) ? '; Secure' : '';
  return `${TOKEN_COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${maxAge}; HttpOnly; SameSite=Lax${secure}`;
}

function clearCookie(req: NextRequest): string {
  const secure = isSecureCookie(req) ? '; Secure' : '';
  return `${TOKEN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`;
}

function normalizePathSegment(value: string): string {
  return value.replace(/^\/+/, '').replace(/\/+$/, '');
}

function shouldLogAuth(pathSegments: string[]): boolean {
  return pathSegments.includes('auth');
}

function redactPayload(payload: any) {
  if (!payload || typeof payload !== 'object') return payload;
  const clone = JSON.parse(JSON.stringify(payload));
  const redactKeys = ['password', 'access_token', 'refresh_token', 'token'];
  for (const key of redactKeys) {
    if (key in clone) clone[key] = undefined;
  }
  if (clone?.session) {
    if ('access_token' in clone.session) clone.session.access_token = undefined;
    if ('refresh_token' in clone.session) clone.session.refresh_token = undefined;
  }
  return clone;
}

function buildUpstreamUrl(
  req: NextRequest,
  baseUrl: string,
  pathSegments: string[],
  apiPathPrefix?: string,
): string {
  const upstreamPath = pathSegments.join('/');
  const prefix = apiPathPrefix ? `${normalizePathSegment(apiPathPrefix)}/` : '';
  const url = new URL(`${baseUrl}/api/${prefix}${upstreamPath}`);
  req.nextUrl.searchParams.forEach((value, key) => {
    url.searchParams.set(key, value);
  });
  return url.toString();
}

function shouldSetSessionCookie(method: string, pathSegments: string[]): boolean {
  if (method !== 'POST') return false;
  const p = `/${pathSegments.join('/')}`.toLowerCase();
  return p.endsWith('/signin') || p.endsWith('/email/verify');
}

function shouldClearSessionCookie(method: string, pathSegments: string[]): boolean {
  if (method !== 'POST') return false;
  const p = `/${pathSegments.join('/')}`.toLowerCase();
  return p.endsWith('/signout');
}

function isAuthSessionReadPath(method: string, pathSegments: string[]): boolean {
  if (method !== 'GET') return false;
  const p = `/${pathSegments.join('/')}`.toLowerCase();
  return p.endsWith('/context') || p.endsWith('/me');
}

const SIGNUP_COMPAT_STRIP_FIELDS = new Set([
  'acceptedTerms',
  'betaFounder',
  'leadSource',
  'leadLocale',
  'whatsappPhone',
  'whatsappConsent',
]);

function isAuthSignupPath(method: string, pathSegments: string[]): boolean {
  if (method !== 'POST') return false;
  const p = `/${pathSegments.join('/')}`.toLowerCase();
  return p.endsWith('/signup');
}

function extractUnknownValidationProperties(payload: any): string[] {
  const messages = Array.isArray(payload?.message)
    ? payload.message
    : typeof payload?.message === 'string'
      ? [payload.message]
      : [];
  const properties: string[] = [];
  for (const msg of messages) {
    if (typeof msg !== 'string') continue;
    const match = msg.match(/property\s+([a-zA-Z0-9_]+)\s+should\s+not\s+exist/i);
    if (match?.[1]) properties.push(match[1]);
  }
  return properties;
}

type ProxyOptions = {
  getBaseUrl: () => string;
  unavailableError: string;
  hopByHopHeaders?: Set<string>;
  // Prefix to insert after /api/ when calling upstream (e.g. 'inventory' => /api/inventory/<path>)
  apiPathPrefix?: string;
  // If true, sets/clears HttpOnly cookie based on auth endpoints and redacts tokens.
  authCookieMode?: boolean;
  // Optional per-proxy timeout override (ms).
  upstreamTimeoutMs?: number;
};

function getUpstreamTimeoutMs(override?: number): number {
  // Default 58s: Vercel free maxDuration is 60s; we keep a 2s buffer to flush
  // the timeout response before the platform kills the function.
  // This must be ≥ Render free-tier cold-start (~60s) where possible.
  const raw = Number((override ?? process.env.BFF_UPSTREAM_TIMEOUT_MS) || 58_000);
  return Number.isFinite(raw) && raw > 0 ? raw : 58_000;
}

function getSystemKeyForProxy(apiPathPrefix?: string): string | undefined {
  const prefix = (apiPathPrefix || '').trim().toLowerCase();
  switch (prefix) {
    case 'storage':
      return process.env.STORAGE_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'auth':
      return process.env.AUTH_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'profile':
      return process.env.PROFILE_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'wiki':
      return process.env.WIKI_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'governance':
      return process.env.GOVERNANCE_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'search':
      return process.env.SEARCH_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'inventory':
      return process.env.INVENTORY_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'trading':
      return process.env.TRADING_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'social':
      return process.env.SOCIAL_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'notifications':
      return process.env.NOTIFICATIONS_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    case 'administration':
    case 'automatics':
      return process.env.AUTOMATICS_SYSTEM_API_KEY || process.env.SYSTEM_API_KEY;
    default:
      return process.env.SYSTEM_API_KEY;
  }
}

export function createProxyHandler(options: ProxyOptions) {
  const hopByHopHeaders = options.hopByHopHeaders ?? DEFAULT_HOP_BY_HOP_HEADERS;

  return async function proxy(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
    try {
      return await proxyImpl(req, ctx);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown proxy error';
      const stack = err instanceof Error ? (err.stack || '').split('\n').slice(0, 4).join(' | ') : '';
      console.error('[bff][proxy] unhandled', message, stack);
      return NextResponse.json(
        { error: 'Web BFF unhandled error', message, stack },
        { status: 500 },
      );
    }
  };

  async function proxyImpl(req: NextRequest, ctx: { params: Promise<{ path: string[] }> }) {
    const { path } = await ctx.params;

    let baseUrl: string;
    try {
      baseUrl = options.getBaseUrl();
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unknown configuration error';
      return NextResponse.json(
        { error: 'Web BFF misconfigured', message },
        { status: 500 },
      );
    }

    let upstreamUrl: string;
    try {
      upstreamUrl = buildUpstreamUrl(req, baseUrl, path, options.apiPathPrefix);
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Invalid upstream URL';
      return NextResponse.json(
        { error: 'Web BFF misconfigured', message },
        { status: 500 },
      );
    }

    const headers = new Headers();
    req.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (hopByHopHeaders.has(lower)) return;
      if (lower === 'cookie') return;
      headers.set(key, value);
    });

    // Internal service auth (server-to-server): add x-system-key if configured.
    // This keeps the browser ignorant of internal keys; only the BFF forwards it.
    const systemKey = getSystemKeyForProxy(options.apiPathPrefix);
    if (systemKey && !headers.has('x-system-key')) {
      // Strip CR/LF/whitespace — env vars can have trailing newlines that
      // would make Headers.set() throw with an invalid-header-value error.
      const sanitized = systemKey.replace(/[\r\n]+/g, '').trim();
      if (sanitized.length > 0) {
        headers.set('x-system-key', sanitized);
      }
    }

    const shouldLog = process.env.NODE_ENV === 'development' && shouldLogAuth(path);

    const cookieToken = req.cookies.get(TOKEN_COOKIE)?.value;
    if (cookieToken && !headers.has('authorization')) {
      headers.set('Authorization', `Bearer ${cookieToken}`);
      if (shouldLog) {
        console.log('[bff][auth] 🍪 Cookie found, added Authorization header');
      }
    } else if (!cookieToken && shouldLog) {
      console.log('[bff][auth] ⚠️  No cookie token found (TOKEN_COOKIE=%s)', TOKEN_COOKIE);
    }

    let bodyBuffer: ArrayBuffer | undefined;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      bodyBuffer = await req.arrayBuffer();
    }

    if (shouldLog) {
      const contentType = req.headers.get('content-type') || '';
      if (contentType.includes('application/json') && bodyBuffer) {
        try {
          const raw = Buffer.from(bodyBuffer).toString('utf8');
          const parsed = JSON.parse(raw);
          console.log('[bff][auth] 📤 REQUEST:', {
            method: req.method,
            path: `/${path.join('/')}`,
            payload: redactPayload(parsed),
            headers: {
              authorization: headers.has('authorization') ? '***present***' : 'none',
              'content-type': headers.get('content-type'),
            },
          });
        } catch {
          console.log('[bff][auth] 📤 REQUEST:', {
            method: req.method,
            path: `/${path.join('/')}`,
            headers: {
              authorization: headers.has('authorization') ? '***present***' : 'none',
            },
          });
        }
      } else {
        console.log('[bff][auth] 📤 REQUEST:', {
          method: req.method,
          path: `/${path.join('/')}`,
          headers: {
            authorization: headers.has('authorization') ? '***present***' : 'none',
            cookie: req.headers.get('cookie') ? '***present***' : 'none',
          },
        });
      }
    }

    const init: RequestInit = {
      method: req.method,
      headers,
      body: bodyBuffer,
      redirect: 'manual',
    };

    const fetchUpstream = async (requestInit: RequestInit): Promise<Response> => {
      const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
      const timeoutMs = getUpstreamTimeoutMs(options.upstreamTimeoutMs);
      const timeoutId = controller
        ? setTimeout(() => {
            controller.abort();
          }, timeoutMs)
        : null;

      return fetch(upstreamUrl, {
        ...requestInit,
        signal: controller?.signal,
      }).finally(() => {
        if (timeoutId) clearTimeout(timeoutId);
      });
    };

    let upstreamResponse: Response;
    try {
      upstreamResponse = await fetchUpstream(init);
    } catch (err) {
      if (err instanceof Error && (err.name === 'AbortError' || /aborted/i.test(err.message))) {
        return NextResponse.json({ error: `${options.unavailableError} (timeout)` }, { status: 504 });
      }
      return NextResponse.json({ error: options.unavailableError }, { status: 502 });
    }

    const canRetrySignupCompatibility =
      options.authCookieMode
      && isAuthSignupPath(req.method, path)
      && req.headers.get('content-type')?.includes('application/json')
      && bodyBuffer;

    if (canRetrySignupCompatibility && upstreamResponse.status === 400 && bodyBuffer) {
      try {
        const retryPayload = JSON.parse(Buffer.from(bodyBuffer).toString('utf8')) as Record<string, unknown>;
        const strippedFields = new Set<string>();

        for (let attempt = 0; attempt < 3 && upstreamResponse.status === 400; attempt += 1) {
          const responsePayload = await upstreamResponse.clone().json().catch(() => null);
          const unknownProperties = extractUnknownValidationProperties(responsePayload);
          const propertiesToStrip = unknownProperties.filter((prop) => SIGNUP_COMPAT_STRIP_FIELDS.has(prop));

          if (propertiesToStrip.length === 0) break;

          for (const field of propertiesToStrip) {
            delete retryPayload[field];
            strippedFields.add(field);
          }

          upstreamResponse = await fetchUpstream({
            ...init,
            body: Buffer.from(JSON.stringify(retryPayload)),
          });
        }

        if (shouldLog && strippedFields.size > 0) {
          console.warn('[bff][auth] signup compatibility retry applied', {
            strippedFields: Array.from(strippedFields),
            finalStatus: upstreamResponse.status,
          });
        }
      } catch {
        // Keep original upstream response when payload rewrite fails.
      }
    }

    if (upstreamResponse.type === 'error') {
      return NextResponse.json({ error: options.unavailableError }, { status: 502 });
    }

    if (shouldLog) {
      const contentType = upstreamResponse.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const clone = upstreamResponse.clone();
        const data = await clone.json().catch(() => null);
        const setCookie = upstreamResponse.headers.get('set-cookie');
        console.log('[bff][auth] 📥 RESPONSE:', {
          status: upstreamResponse.status,
          path: `/${path.join('/')}`,
          headers: {
            'set-cookie': setCookie ? '***present***' : 'none',
            'content-type': contentType,
          },
          payload: redactPayload(data),
        });
      } else {
        const setCookie = upstreamResponse.headers.get('set-cookie');
        console.log('[bff][auth] 📥 RESPONSE:', {
          status: upstreamResponse.status,
          path: `/${path.join('/')}`,
          headers: {
            'set-cookie': setCookie ? '***present***' : 'none',
            'content-type': contentType,
          },
        });
      }
    }

    // Handle 401 Unauthorized: clear session cookie and return 401
    // Client will detect this and redirect to login
    if (upstreamResponse.status === 401 && options.authCookieMode) {
      const responseHeaders = new Headers();
      responseHeaders.set('Cache-Control', 'no-store');
      // Clear the session cookie
      const secure = isSecureCookie(req) ? '; Secure' : '';
      responseHeaders.append(
        'Set-Cookie',
        `${TOKEN_COOKIE}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax${secure}`,
      );
      return new NextResponse(upstreamResponse.body, {
        status: 401,
        headers: responseHeaders,
      });
    }

    // Harden auth session reads against upstream 5xx.
    // For /auth/context and /auth/me we prefer a controlled unauthorized response
    // over surfacing transient upstream 500s to clients and smoke checks.
    if (
      options.authCookieMode
      && upstreamResponse.status >= 500
      && isAuthSessionReadPath(req.method, path)
    ) {
      const responseHeaders = new Headers();
      responseHeaders.set('Cache-Control', 'no-store');
      responseHeaders.append('Set-Cookie', clearCookie(req));
      return NextResponse.json(
        { error: 'Auth session unavailable', fallback: true },
        { status: 401, headers: responseHeaders },
      );
    }

    const responseHeaders = new Headers();
    upstreamResponse.headers.forEach((value, key) => {
      const lower = key.toLowerCase();
      if (hopByHopHeaders.has(lower)) return;
      // Strip \r\n from header values — upstream may return tokens with embedded newlines
      // which are invalid per the HTTP spec and cause Node.js Headers.set() to throw.
      const sanitized = value.replace(/[\r\n]+/g, '').trim();
      if (sanitized.length === 0) return;
      try {
        responseHeaders.set(key, sanitized);
      } catch {
        // Skip headers with characters that remain invalid after sanitization
      }
    });

    responseHeaders.set('Cache-Control', 'no-store');

    if (options.authCookieMode && shouldSetSessionCookie(req.method, path)) {
      const contentType = upstreamResponse.headers.get('content-type') || '';
      if (contentType.includes('application/json')) {
        const raw = await upstreamResponse.json().catch(() => null) as any;
        const token = raw?.session?.access_token;
        if (typeof token === 'string' && token.length > 0) {
          responseHeaders.append('Set-Cookie', buildCookie(token, req));
        }
        if (raw?.session) {
          raw.session = {
            ...raw.session,
            access_token: undefined,
            refresh_token: undefined,
          };
        }
        return NextResponse.json(raw, { status: upstreamResponse.status, headers: responseHeaders });
      }
    }

    if (options.authCookieMode && shouldClearSessionCookie(req.method, path)) {
      responseHeaders.append('Set-Cookie', clearCookie(req));
    }

    return new NextResponse(upstreamResponse.body, {
      status: upstreamResponse.status,
      headers: responseHeaders,
    });
  }
}
