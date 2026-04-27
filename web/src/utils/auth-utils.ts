/**
 * Auth Utilities - Lógica de autenticación y redireccionamiento
 */

import { Role, ROLE_DESCRIPTIONS, ROLE_LABELS } from '@collexionis/lib';

export { Role, ROLE_DESCRIPTIONS, ROLE_LABELS };

/**
 * Mapeo de Role → Ruta de redirección
 * Determina a qué panel va cada usuario según su rol
 *
 * COLLECTOR → Panel básico para coleccionar/comprar
 * SELLER → Panel de vendedor con inventario
 * COMMERCE → Tienda con más opciones
 * COMPANY → Gestión empresarial con team management
 * SYSTEM → Admin panel acceso total
 */
export const ROLE_PATHS: Record<Role, string> = {
  COLLECTOR: '/Collector',
  SELLER: '/Seller',
  COMMERCE: '/Commerce',
  COMPANY: '/Company',
  SYSTEM: '/System',
};

type BetaRole = Role | 'ADMIN';

export const ROLE_BETA_PATHS: Record<BetaRole, string> = {
  COLLECTOR: '/Collector',
  SELLER: '/Seller',
  COMMERCE: '/Commerce',
  COMPANY: '/Company',
  SYSTEM: '/System',
  ADMIN: '/System',
};

/**
 * Obtener ruta de redirección según role
 * Default: COLLECTOR (/Collector)
 */
export function getRedirectPathByRole(role?: string): string {
  const upper = (role || '').toUpperCase();
  const values = Object.values(Role) as string[];
  const validRole = values.includes(upper) ? (upper as Role) : Role.COLLECTOR;
  return ROLE_PATHS[validRole];
}

export function getBetaRedirectPathByRole(role?: string): string {
  const validRole = role as BetaRole;
  return ROLE_BETA_PATHS[validRole] || ROLE_BETA_PATHS.COLLECTOR;
}
