/**
 * Utilidades JWT compartidas para manejo de tokens
 * Usadas en web y mobile
 */

/**
 * Decodificar JWT sin verificación (solo lectura de payload)
 * NOTA: Esto no verifica la firma, solo lee el payload
 */
export function decodeJWT<T = any>(token: string): T | null {
  if (!token) return null;

  try {
    const parts = token.split('.');
    if (parts.length !== 3) return null;

    const payload = parts[1];
    const normalized = payload.replace(/-/g, '+').replace(/_/g, '/');
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4);
    const decoded = atob(padded);
    return JSON.parse(decoded) as T;
  } catch {
    return null;
  }
}

/**
 * Obtener sub (user ID) del token JWT
 */
export function getSubFromToken(token: string): string | null {
  const payload = decodeJWT<{ sub?: string; user_id?: string }>(token);
  return payload?.sub || payload?.user_id || null;
}

/**
 * Verificar si el token está expirado
 */
export function isTokenExpired(token: string): boolean {
  const payload = decodeJWT<{ exp?: number }>(token);
  if (!payload?.exp) return true;

  const now = Math.floor(Date.now() / 1000);
  return now >= payload.exp;
}

/**
 * Obtener tiempo de expiración del token
 */
export function getTokenExpiration(token: string): Date | null {
  const payload = decodeJWT<{ exp?: number }>(token);
  if (!payload?.exp) return null;

  return new Date(payload.exp * 1000);
}
