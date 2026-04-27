/**
 * USER ROLE ENUM
 *
 * Define roles de usuario en la aplicación (diferente a ActorType)
 *
 * ActorType (INDIVIDUAL, ORGANIZATION): ¿Quién soy en el sistema?
 * Role (COLLECTOR, SELLER, COMMERCE, COMPANY, SYSTEM): ¿Qué puedo hacer? ¿Qué panel veo?
 *
 * Redireccionamiento:
 * - COLLECTOR → /collector (panel básico, compra/venta simple)
 * - SELLER → /seller (panel de vendedor, inventario)
 * - COMMERCE → /commerce (tienda, más opciones)
 * - COMPANY → /company (empresa, team management, settings robusto)
 * - SYSTEM → /system (admin panel, acceso a todo)
 */
export enum Role {
  COLLECTOR = 'COLLECTOR',
  SELLER = 'SELLER',
  COMMERCE = 'COMMERCE',
  COMPANY = 'COMPANY',
  SYSTEM = 'SYSTEM',
}

export const DEFAULT_ROLE = Role.COLLECTOR;

export const ROLE_LABELS: Record<Role, string> = {
  [Role.COLLECTOR]: 'Coleccionista',
  [Role.SELLER]: 'Vendedor',
  [Role.COMMERCE]: 'Comercio',
  [Role.COMPANY]: 'Empresa',
  [Role.SYSTEM]: 'Sistema',
};

export const ROLE_DESCRIPTIONS: Record<Role, string> = {
  [Role.COLLECTOR]: 'Panel básico para coleccionar y comprar artículos',
  [Role.SELLER]: 'Panel para vendedores con inventario y estadísticas',
  [Role.COMMERCE]: 'Tienda con más opciones y personalizaciones',
  [Role.COMPANY]: 'Gestión empresarial completa con team management',
  [Role.SYSTEM]: 'Acceso administrativo total del sistema',
};

/**
 * Mapeo de role → ruta de redirección
 */
export const ROLE_REDIRECT_PATHS: Record<Role, string> = {
  [Role.COLLECTOR]: '/collector',
  [Role.SELLER]: '/seller',
  [Role.COMMERCE]: '/commerce',
  [Role.COMPANY]: '/company',
  [Role.SYSTEM]: '/system',
};
