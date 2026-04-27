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
    // Row 1 (visible)
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'MyShowcase', label: 'Mi Vitrina', iconName: 'grid', route: '/(tabs)/MyShowcase' },
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'PublicShowcase', label: 'Vitrina', iconName: 'storefront', route: '/(tabs)/PublicShowcase' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },

    // Row 2 (expandable: Wiki + governance)
    { key: 'Suggest', label: 'Sugerir', iconName: 'add-circle', route: '/(tabs)/Suggest' },
    { key: 'Wiki', label: 'Wiki', iconName: 'book', route: '/(tabs)/Wiki' },
    { key: 'Votations', label: 'Votaciones', iconName: 'podium', route: '/(tabs)/Votations' },
    { key: 'Wishlist', label: 'Wishlist', iconName: 'heart', route: '/(tabs)/Wishlist' },
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },

    // Row 3 (expandable: social + personal)
    { key: 'Clans', label: 'Clan', iconName: 'people', route: '/(tabs)/Clans' },
    { key: 'Transactions', label: 'Transacciones', iconName: 'receipt', route: '/(tabs)/Transactions' },
    { key: 'Conversations', label: 'Conversaciones', iconName: 'chatbubbles', route: '/(tabs)/Conversations' },
    { key: 'Offers', label: 'Ofertas', iconName: 'checkmark-done', route: '/(tabs)/Offers' },
    { key: 'Profile', label: 'Perfil', iconName: 'person', route: '/(tabs)/Profile' },
    { key: 'Settings', label: 'Configuración', iconName: 'settings', route: '/(tabs)/Settings' },
  ],

  [Role.SELLER]: [
    // Row 1 (visible)
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'Dashboard', label: 'Dashboard', iconName: 'bar-chart', route: '/(tabs)/Dashboard', feature: 'view_analytics' },
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'sell_items' },
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'MyShowcase', label: 'Mi Vitrina', iconName: 'grid', route: '/(tabs)/MyShowcase' },

    // Row 2 (expandable)
    { key: 'PublicShowcase', label: 'Vitrina', iconName: 'storefront', route: '/(tabs)/PublicShowcase' },
    { key: 'Reputation', label: 'Reputación', iconName: 'star', route: '/(tabs)/Reputation', feature: 'view_reputation' },
    { key: 'Offers', label: 'Ofertas', iconName: 'checkmark-done', route: '/(tabs)/Offers' },
    { key: 'Trades', label: 'Intercambios', iconName: 'swap-horizontal', route: '/(tabs)/Trades', feature: 'trading' },
    { key: 'Transactions', label: 'Transacciones', iconName: 'receipt', route: '/(tabs)/Transactions' },
    { key: 'Conversations', label: 'Conversaciones', iconName: 'chatbubbles', route: '/(tabs)/Conversations' },

    // Row 3 (expandable)
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },
    { key: 'Profile', label: 'Perfil', iconName: 'person', route: '/(tabs)/Profile' },
    { key: 'Settings', label: 'Configuración', iconName: 'settings', route: '/(tabs)/Settings' },
  ],

  [Role.COMMERCE]: [
    // Row 1 (visible)
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'Dashboard', label: 'Dashboard', iconName: 'bar-chart', route: '/(tabs)/Dashboard', feature: 'view_analytics' },
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'sell_items' },
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'MyShowcase', label: 'Mi Vitrina', iconName: 'grid', route: '/(tabs)/MyShowcase' },

    // Row 2 (expandable)
    { key: 'CommerceProfile', label: 'Perfil Comercio', iconName: 'business', route: '/(tabs)/CommerceProfile', feature: 'manage_store' },
    { key: 'PublicShowcase', label: 'Vitrina', iconName: 'storefront', route: '/(tabs)/PublicShowcase' },
    { key: 'Products', label: 'Productos', iconName: 'pricetag', route: '/(tabs)/Products', feature: 'manage_store' },
    { key: 'Trades', label: 'Intercambios', iconName: 'swap-horizontal', route: '/(tabs)/Trades', feature: 'trading' },
    { key: 'Orders', label: 'Pedidos', iconName: 'receipt', route: '/(tabs)/Orders', feature: 'manage_store' },

    // Row 3 (expandable)
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
    { key: 'Analytics', label: 'Análisis', iconName: 'analytics', route: '/(tabs)/Analytics', feature: 'view_analytics' },
    { key: 'Customers', label: 'Clientes', iconName: 'people', route: '/(tabs)/Customers', feature: 'manage_store' },
    { key: 'Promotions', label: 'Promociones', iconName: 'megaphone', route: '/(tabs)/Promotions', feature: 'manage_store' },
    { key: 'Profile', label: 'Perfil', iconName: 'person', route: '/(tabs)/Profile' },
    { key: 'Settings', label: 'Configuración', iconName: 'settings', route: '/(tabs)/Settings' },
  ],

  [Role.COMPANY]: [
    // Row 1 (visible)
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'Dashboard', label: 'Dashboard', iconName: 'bar-chart', route: '/(tabs)/Dashboard', feature: 'view_analytics' },
    { key: 'CompanyProfile', label: 'Perfil Empresa', iconName: 'business', route: '/(tabs)/CompanyProfile', feature: 'manage_team' },
    { key: 'Employees', label: 'Empleados', iconName: 'people', route: '/(tabs)/Employees', feature: 'manage_team' },
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'sell_items' },

    // Row 2 (expandable)
    { key: 'MyCollections', label: 'Colección', iconName: 'library', route: '/(tabs)/MyCollections' },
    { key: 'MyShowcase', label: 'Mi Vitrina', iconName: 'grid', route: '/(tabs)/MyShowcase' },
    { key: 'Licenses', label: 'Licencias', iconName: 'key', route: '/(tabs)/Licenses', feature: 'manage_team' },
    { key: 'Metrics', label: 'Métricas', iconName: 'stats-chart', route: '/(tabs)/Metrics', feature: 'view_analytics' },
    { key: 'CommunityInsights', label: 'Insights Comunidad', iconName: 'analytics', route: '/(tabs)/CommunityInsights', feature: 'view_analytics' },

    // Row 3 (expandable)
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
    { key: 'Releases', label: 'Lanzamientos', iconName: 'rocket', route: '/(tabs)/Releases', feature: 'manage_store' },
    { key: 'Reports', label: 'Reportes', iconName: 'document-text', route: '/(tabs)/Reports', feature: 'view_analytics' },
    { key: 'Validations', label: 'Validaciones', iconName: 'checkmark-circle', route: '/(tabs)/Validations', feature: 'manage_team' },
    { key: 'Variants', label: 'Variantes', iconName: 'options', route: '/(tabs)/Variants' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },
  ],

  [Role.SYSTEM]: [
    // Row 1 (visible)
    { key: 'Home', label: 'Inicio', iconName: 'home', route: '/(tabs)/Home' },
    { key: 'Users', label: 'Usuarios', iconName: 'people', route: '/(tabs)/Users', feature: 'manage_users' },
    { key: 'Collections', label: 'Colecciones', iconName: 'layers', route: '/(tabs)/Collections', feature: 'manage_users' },
    { key: 'Items', label: 'Items', iconName: 'cube', route: '/(tabs)/Items', feature: 'manage_users' },
    { key: 'Transactions', label: 'Transacciones', iconName: 'receipt', route: '/(tabs)/Transactions', feature: 'manage_transactions' },
    { key: 'Conversations', label: 'Conversaciones', iconName: 'chatbubbles', route: '/(tabs)/Conversations', feature: 'manage_transactions' },

    // Row 2 (expandable)
    { key: 'Votations', label: 'Votaciones', iconName: 'podium', route: '/(tabs)/Votations', feature: 'manage_users' },
    { key: 'Achievements', label: 'Logros', iconName: 'trophy', route: '/(tabs)/Achievements', feature: 'manage_users' },
    { key: 'Metrics', label: 'Métricas', iconName: 'stats-chart', route: '/(tabs)/Metrics', feature: 'view_analytics' },
    { key: 'Audit', label: 'Auditoría', iconName: 'list', route: '/(tabs)/Audit', feature: 'manage_users' },
    { key: 'Notifications', label: 'Notificaciones', iconName: 'notifications', route: '/(tabs)/Notifications' },

    // Row 3 (expandable)
    { key: 'Discover', label: 'Exploración', iconName: 'map', route: '/(tabs)/Discover' },
    { key: 'Roles', label: 'Roles', iconName: 'shield', route: '/(tabs)/Roles', feature: 'manage_users' },
    { key: 'Permissions', label: 'Permisos', iconName: 'lock-closed', route: '/(tabs)/Permissions', feature: 'manage_users' },
    { key: 'Reports', label: 'Reportes', iconName: 'document-text', route: '/(tabs)/Reports', feature: 'view_analytics' },
    { key: 'Health', label: 'Salud del Sistema', iconName: 'pulse', route: '/(tabs)/Health', feature: 'manage_users' },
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
