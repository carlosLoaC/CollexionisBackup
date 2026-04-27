import { decodeJWT, getSubFromToken, isTokenExpired } from '@collexionis/lib';

export function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  try {
    return window.localStorage.getItem('sb-access-token');
  } catch {
    return null;
  }
}

export function setToken(token: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem('sb-access-token', token);

    let maxAge = 7 * 24 * 60 * 60;
    try {
      const payload = JSON.parse(atob(token.split('.')[1]));
      if (payload.exp) {
        const now = Math.floor(Date.now() / 1000);
        maxAge = Math.max(payload.exp - now, 0);
      }
    } catch {
    }

    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const secureAttr = isHttps ? '; Secure' : '';
    document.cookie = `sb-access-token=${token}; path=/; max-age=${maxAge}; SameSite=Lax${secureAttr}`;
  } catch {
  }
}

export function clearToken(): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.removeItem('sb-access-token');

    const isHttps = typeof window !== 'undefined' && window.location?.protocol === 'https:';
    const secureAttr = isHttps ? '; Secure' : '';
    document.cookie = `sb-access-token=; path=/; max-age=0; SameSite=Lax${secureAttr}`;
  } catch {
  }
}

export function getUserId(): string | null {
  const token = getToken();
  if (!token) return null;
  return getSubFromToken(token);
}

export function getActiveActorId(): string | null {
  const token = getToken();
  if (!token) return null;
  const payload = decodeJWT<{ activeActorId?: string }>(token);
  return payload?.activeActorId || null;
}

export function decodeToken<T = any>(token: string): T | null {
  return decodeJWT<T>(token);
}

export function isAuthTokenExpired(): boolean {
  const token = getToken();
  if (!token) return true;
  return isTokenExpired(token);
}
