import { Role } from '@collexionis/lib';
import type { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';

// Type for Ionicons icon names
type IoniconsName = ComponentProps<typeof Ionicons>['name'];

export interface MenuItem {
  key: string;
  label: string;
  iconName: IoniconsName;
  route?: string; // Para navegación futura
  feature?: string; // Feature para validación de permisos
}

/**
 * Menús por rol - Alineados con los menús web
 * Estructura: 5 elementos por fila al colapsado, 10-15 al expandido
 */
export const ROLE_MENUS: Record<Role, MenuItem[]> = {
  [Role.COLLECTOR]: [
    // Row 1 — Núcleo diario (Inicio centrado)
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'Wishlist', label: 'Wishlist', iconName: 'heart', route: '/(tabs)/Wishlist' },
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'Search', label: 'Buscar', iconName: 'search', route: '/(tabs)/Search' },
    { key: 'PublicShowcase', label: 'Vitrina', iconName: 'storefront', route: '/(tabs)/PublicShowcase' },

    // Row 2 — Comunidad y descubrimiento
    { key: 'Wiki', label: 'Wiki', iconName: 'book', route: '/(tabs)/Wiki' },
    { key: 'Clans', label: 'Clan', iconName: 'people', route: '/(tabs)/Clans' },
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },
    { key: 'Votations', label: 'Votaciones', iconName: 'podium', route: '/(tabs)/Votations' },

    // Row 3 — Transaccional y personal
    { key: 'Wallet', label: 'Wallet', iconName: 'wallet', route: '/(tabs)/Wallet' },
    { key: 'Offers', label: 'Ofertas', iconName: 'checkmark-done', route: '/(tabs)/Offers' },
    { key: 'Profile', label: 'Perfil', iconName: 'person', route: '/(tabs)/Profile' },
    { key: 'Conversations', label: 'Conversaciones', iconName: 'chatbubbles', route: '/(tabs)/Conversations' },
    { key: 'Reputation', label: 'Reputación', iconName: 'star', route: '/(tabs)/Reputation' },
  ],

  [Role.SELLER]: [
    // Row 1 — Núcleo del vendedor (Inicio centrado)
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'sell_items' },
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'MyShowcase', label: 'Mi Vitrina', iconName: 'grid', route: '/(tabs)/MyShowcase' },
    { key: 'Dashboard', label: 'Dashboard', iconName: 'bar-chart', route: '/(tabs)/Dashboard', feature: 'view_analytics' },

    // Row 2 — Comercial y transaccional (Vitrina pública centrada)
    { key: 'Trades', label: 'Intercambios', iconName: 'swap-horizontal', route: '/(tabs)/Trades', feature: 'trading' },
    { key: 'Offers', label: 'Ofertas', iconName: 'checkmark-done', route: '/(tabs)/Offers' },
    { key: 'PublicShowcase', label: 'Vitrina', iconName: 'storefront', route: '/(tabs)/PublicShowcase' },
    { key: 'Transactions', label: 'Transacciones', iconName: 'receipt', route: '/(tabs)/Transactions' },
    { key: 'Conversations', label: 'Conversaciones', iconName: 'chatbubbles', route: '/(tabs)/Conversations' },

    // Row 3 — Personal y sistema (Perfil centrado)
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },
    { key: 'Profile', label: 'Perfil', iconName: 'person', route: '/(tabs)/Profile' },
    { key: 'Reputation', label: 'Reputación', iconName: 'star', route: '/(tabs)/Reputation', feature: 'view_reputation' },
    { key: 'Settings', label: 'Configuración', iconName: 'settings', route: '/(tabs)/Settings' },
  ],

  [Role.COMMERCE]: [
    // Row 1 — Núcleo del comercio (Inicio centrado)
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'sell_items' },
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'MyShowcase', label: 'Mi Vitrina', iconName: 'grid', route: '/(tabs)/MyShowcase' },
    { key: 'Dashboard', label: 'Dashboard', iconName: 'bar-chart', route: '/(tabs)/Dashboard', feature: 'view_analytics' },

    // Row 2 — Comercial (Vitrina pública centrada)
    { key: 'Products', label: 'Productos', iconName: 'pricetag', route: '/(tabs)/Products', feature: 'manage_store' },
    { key: 'Trades', label: 'Intercambios', iconName: 'swap-horizontal', route: '/(tabs)/Trades', feature: 'trading' },
    { key: 'PublicShowcase', label: 'Vitrina', iconName: 'storefront', route: '/(tabs)/PublicShowcase' },
    { key: 'Orders', label: 'Pedidos', iconName: 'receipt', route: '/(tabs)/Orders', feature: 'manage_store' },
    { key: 'Promotions', label: 'Promociones', iconName: 'megaphone', route: '/(tabs)/Promotions', feature: 'manage_store' },

    // Row 3 — Negocio y personal (Perfil centrado)
    { key: 'Customers', label: 'Clientes', iconName: 'people', route: '/(tabs)/Customers', feature: 'manage_store' },
    { key: 'Analytics', label: 'Análisis', iconName: 'analytics', route: '/(tabs)/Analytics', feature: 'view_analytics' },
    { key: 'Profile', label: 'Perfil', iconName: 'person', route: '/(tabs)/Profile' },
    { key: 'CommerceProfile', label: 'Perfil Comercio', iconName: 'business', route: '/(tabs)/CommerceProfile', feature: 'manage_store' },
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
    { key: 'Settings', label: 'Configuración', iconName: 'settings', route: '/(tabs)/Settings' },
  ],

  [Role.COMPANY]: [
    // Row 1 — Núcleo de empresa (Inicio centrado)
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'sell_items' },
    { key: 'Employees', label: 'Empleados', iconName: 'people', route: '/(tabs)/Employees', feature: 'manage_team' },
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'CompanyProfile', label: 'Perfil Empresa', iconName: 'business', route: '/(tabs)/CompanyProfile', feature: 'manage_team' },
    { key: 'Dashboard', label: 'Dashboard', iconName: 'bar-chart', route: '/(tabs)/Dashboard', feature: 'view_analytics' },

    // Row 2 — Producto y catálogo (Mi Vitrina centrada)
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'Releases', label: 'Lanzamientos', iconName: 'rocket', route: '/(tabs)/Releases', feature: 'manage_store' },
    { key: 'MyShowcase', label: 'Mi Vitrina', iconName: 'grid', route: '/(tabs)/MyShowcase' },
    { key: 'Variants', label: 'Variantes', iconName: 'options', route: '/(tabs)/Variants' },
    { key: 'Validations', label: 'Validaciones', iconName: 'checkmark-circle', route: '/(tabs)/Validations', feature: 'manage_team' },

    // Row 3 — Analítica y operación (Métricas centradas)
    { key: 'CommunityInsights', label: 'Insights Comunidad', iconName: 'analytics', route: '/(tabs)/CommunityInsights', feature: 'view_analytics' },
    { key: 'Reports', label: 'Reportes', iconName: 'document-text', route: '/(tabs)/Reports', feature: 'view_analytics' },
    { key: 'Metrics', label: 'Métricas', iconName: 'stats-chart', route: '/(tabs)/Metrics', feature: 'view_analytics' },
    { key: 'Licenses', label: 'Licencias', iconName: 'key', route: '/(tabs)/Licenses', feature: 'manage_team' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
  ],

  [Role.SYSTEM]: [
    // Row 1 — Núcleo de sistema (Inicio centrado)
    { key: 'Users', label: 'Usuarios', iconName: 'people', route: '/(tabs)/Users', feature: 'manage_users' },
    { key: 'Collections', label: 'Colecciones', iconName: 'layers', route: '/(tabs)/Collections', feature: 'manage_users' },
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'manage_users' },
    { key: 'Transactions', label: 'Transacciones', iconName: 'receipt', route: '/(tabs)/Transactions', feature: 'manage_transactions' },

    // Row 2 — Comunidad y mensajería (Logros centrados)
    { key: 'Conversations', label: 'Conversaciones', iconName: 'chatbubbles', route: '/(tabs)/Conversations', feature: 'manage_transactions' },
    { key: 'Votations', label: 'Votaciones', iconName: 'podium', route: '/(tabs)/Votations', feature: 'manage_users' },
    { key: 'Achievements', label: 'Logros', iconName: 'trophy', route: '/(tabs)/Achievements', feature: 'manage_users' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },
    { key: 'Reports', label: 'Reportes', iconName: 'document-text', route: '/(tabs)/Reports', feature: 'view_analytics' },

    // Row 3 — Gobernanza y operación (Auditoría centrada)
    { key: 'Roles', label: 'Roles', iconName: 'shield', route: '/(tabs)/Roles', feature: 'manage_users' },
    { key: 'Permissions', label: 'Permisos', iconName: 'lock-closed', route: '/(tabs)/Permissions', feature: 'manage_users' },
    { key: 'Audit', label: 'Auditoría', iconName: 'list', route: '/(tabs)/Audit', feature: 'manage_users' },
    { key: 'Metrics', label: 'Métricas', iconName: 'stats-chart', route: '/(tabs)/Metrics', feature: 'view_analytics' },
    { key: 'Health', label: 'Salud del Sistema', iconName: 'pulse', route: '/(tabs)/Health', feature: 'manage_users' },
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
  ],
};

/**
 * Obtener items del menú para un rol
 */
export function getMenuItemsForRole(role: Role): MenuItem[] {
  return ROLE_MENUS[role] || ROLE_MENUS[Role.COLLECTOR];
}

/**
 * Agrupar items en filas (5 por fila)
 */
export function groupMenuItemsInRows(items: MenuItem[]): MenuItem[][] {
  const rows: MenuItem[][] = [];
  for (let i = 0; i < items.length; i += 5) {
    rows.push(items.slice(i, i + 5));
  }
  return rows;
}
