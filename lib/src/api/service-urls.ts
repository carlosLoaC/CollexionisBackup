/**
 *ServiceURLs Centralizado - Backend
 * Usado por microservicios para hacer llamadas inter-servicio
 *
 * Valida URLs desde env variables y proporciona:
 * - Fallback a localhost: XXX para desarrollo local
 * - Soporte para URLs de Render en producción
 * - Type safety y validación de URLs
 */

export type ServiceName =
  | 'auth'
  | 'profile'
  | 'email'
  | 'wiki'
  | 'governance'
  | 'search'
  | 'inventory'
  | 'trading'
  | 'social'
  | 'notifications'
  | 'content'
  | 'automatics';

export interface ServiceUrls {
  auth: string;
  profile: string;
  email: string;
  wiki: string;
  governance: string;
  search: string;
  inventory: string;
  trading: string;
  social: string;
  notifications: string;
  content: string;
  automatics: string;
}

/**
 * Obtiene el puerto del servicio
 */
export function getServicePort(service: ServiceName): number {
  const portMap: Record<ServiceName, number> = {
    auth: 3000,
    profile: 3003,
    email: 3002,
    wiki: 3004,
    governance: 3005,
    search: 3006,
    inventory: 3007,
    trading: 3008,
    social: 3009,
    notifications: 3010,
    content: 3011,
    automatics: 3012,
  };
  return portMap[service];
}

/**
 * Obtiene la variable de entorno para una URL de servicio
 */
function getServiceEnvKey(service: ServiceName): string {
  const keyMap: Record<ServiceName, string> = {
    auth: 'AUTH_SERVICE_URL',
    profile: 'PROFILE_SERVICE_URL',
    email: 'EMAIL_SERVICE_URL',
    wiki: 'WIKI_SERVICE_URL',
    governance: 'GOVERNANCE_SERVICE_URL',
    search: 'SEARCH_SERVICE_URL',
    inventory: 'INVENTORY_SERVICE_URL',
    trading: 'TRADING_SERVICE_URL',
    social: 'SOCIAL_SERVICE_URL',
    notifications: 'NOTIFICATIONS_SERVICE_URL',
    content: 'CONTENT_SERVICE_URL',
    automatics: 'AUTOMATICS_SERVICE_URL',
  };
  return keyMap[service];
}

/**
 * Valida que la URL sea HTTP o HTTPS válida
 */
function validateUrl(url: string): { valid: boolean; error?: string } {
  if (!url) {
    return { valid: false, error: 'URL is empty' };
  }

  try {
    const parsed = new URL(url);
    if (!['http:', 'https:'].includes(parsed.protocol)) {
      return { valid: false, error: `Invalid protocol: ${parsed.protocol}` };
    }
    return { valid: true };
  } catch (e) {
    return { valid: false, error: `Invalid URL format: ${e instanceof Error ? e.message : String(e)}` };
  }
}

/**
 * Normaliza URL eliminando trailing slash
 */
function normalizeUrl(url: string): string {
  return url.replace(/\/+$/, '');
}

function normalizeServiceHost(value: string | undefined): string | null {
  const host = String(value || '').trim().toLowerCase();
  if (!host) return null;
  // "auto" and wildcard addresses are useful for bind/listen logs, but invalid
  // for inter-service HTTP clients that need a concrete reachable host.
  if (host === 'auto' || host === '0.0.0.0' || host === '::' || host === '[::]') {
    return null;
  }
  return host;
}

/**
 * Construye URL de servicio con fallbacks:
 * 1. Env var específico (ej: PROFILE_SERVICE_URL)
 * 2. IP_ADDRESS y puerto dinámico
 * 3. localhost y puerto dinámico
 */
function buildServiceUrl(service: ServiceName): string {
  const envKey = getServiceEnvKey(service);
  const envUrl = process.env[envKey];

  // Si hay URL en env, usarla (configuración explícita)
  if (envUrl) {
    const normalized = normalizeUrl(envUrl);
    const validation = validateUrl(normalized);
    if (validation.valid) {
      return normalized;
    }
    // Log warning pero no fallar - usar fallback
    console.warn(`[ServiceUrls] Invalid ${envKey}: ${validation.error}, falling back to localhost`);
  }

  // Fallback 1: IP_ADDRESS + puerto dinámico
  const ipAddress = normalizeServiceHost(process.env.IP_ADDRESS);
  const port = getServicePort(service);
  if (ipAddress) {
    return `http://${ipAddress}:${port}`;
  }

  // Fallback 2: localhost + puerto dinámico
  return `http://localhost:${port}`;
}

/**
 * Parsea URLs de host dinámico
 * Soporta: http://${IP_ADDRESS}:3003 ; http://localhost:3001
 */
function parseHostPlaceholders(url: string): string {
  let parsed = url;

  // Reemplazar ${IP_ADDRESS} con valor real
  if (parsed.includes('${IP_ADDRESS}')) {
    const ipAddress = process.env.IP_ADDRESS || 'localhost';
    parsed = parsed.replace(/\$\{IP_ADDRESS\}/g, ipAddress);
  }

  // Reemplazar ${PORT_XXXX} con valores reales
  const portMatches = parsed.matchAll(/\$\{PORT_(\w+)\}/g);
  for (const match of portMatches) {
    const serviceName = match[1].toLowerCase() as ServiceName;
    const port = getServicePort(serviceName);
    parsed = parsed.replace(match[0], String(port));
  }

  return parsed;
}

/**
 * Getter centralizado con caché e inversión de control
 */
class ServiceUrlResolver {
  private cache: Map<ServiceName, string> = new Map();

  resolve(service: ServiceName): string {
    // Caché para evitar recalcular
    if (this.cache.has(service)) {
      return this.cache.get(service)!;
    }

    // Construir URL
    let url = buildServiceUrl(service);

    // Parsear placeholders (${IP_ADDRESS}, ${PORT_XXX})
    url = parseHostPlaceholders(url);

    // Validar URL final
    const validation = validateUrl(url);
    if (!validation.valid) {
      throw new Error(
        `Failed to resolve URL for service "${service}": ${validation.error}\n` +
        `Checked: ${getServiceEnvKey(service)}, IP_ADDRESS, fallback to localhost`,
      );
    }

    // Guardar en caché
    this.cache.set(service, url);
    return url;
  }

  clearCache(): void {
    this.cache.clear();
  }
}

const resolver = new ServiceUrlResolver();

/**
 * Obtiene la URL base de un servicio
 * Uso: `getServiceUrl('profile')` => 'http://192.168.1.9:3003'
 */
export function getServiceUrl(service: ServiceName): string {
  return resolver.resolve(service);
}

/**
 * Obtiene la URL completa de un endpoint
 * Uso: `getServiceEndpoint('profile', '/api/individual/signup')` => 'http://192.168.1.9:3003/api/individual/signup'
 */
export function getServiceEndpoint(service: ServiceName, endpoint: string): string {
  const baseUrl = getServiceUrl(service);
  const normalizedEndpoint = endpoint.startsWith('/') ? endpoint : `/${endpoint}`;
  return `${baseUrl}${normalizedEndpoint}`;
}

/**
 * Limpia el caché de URLs (útil para tests)
 */
export function clearServiceUrlCache(): void {
  resolver.clearCache();
}

/**
 * Log de todas las URLs resueltas actualmente (debug)
 */
export function debugLogServiceUrls(): void {
  const services: ServiceName[] = [
    'auth',
    'profile',
    'email',
    'wiki',
    'governance',
    'search',
    'inventory',
    'trading',
    'social',
    'notifications',
    'content',
    'automatics',
  ];

  console.log('[ServiceUrls] Resolved URLs:');
  for (const service of services) {
    try {
      const url = getServiceUrl(service);
      console.log(`  ${service.padEnd(15)}: ${url}`);
    } catch (e) {
      console.log(`  ${service.padEnd(15)}: ERROR - ${e instanceof Error ? e.message : String(e)}`);
    }
  }
}

/**
 * Obtiene todas las URLs resueltas como objeto
 */
export function getAllServiceUrls(): Partial<ServiceUrls> {
  const services: ServiceName[] = [
    'auth',
    'profile',
    'email',
    'wiki',
    'governance',
    'search',
    'inventory',
    'trading',
    'social',
    'notifications',
    'content',
    'automatics',
  ];

  const result: Partial<ServiceUrls> = {};
  for (const service of services) {
    try {
      result[service] = getServiceUrl(service);
    } catch {
      // Skip services that fail to resolve
    }
  }
  return result;
}
