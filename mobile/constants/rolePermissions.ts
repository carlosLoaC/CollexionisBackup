import { Role } from '@collexionis/lib';

/**
 * Define qué funcionalidades ve cada rol
 */

export type MenuTab =
  | 'Home'
  | 'MyCollections'
  | 'MyItems'
  | 'MyShowcase'
  | 'PublicShowcase'
  | 'Search'
  | 'Profile'
  | 'Notifications'
  | 'Wishlist'
  | 'Transactions'
  | 'Offers'
  | 'Wiki'
  | 'Votations'
  | 'Suggest'
  | 'Discover'
  | 'Clans'
  | 'Conversations'
  | 'Dashboard'
  | 'Items'
  | 'Reputation'
  | 'Trades'
  | 'CommerceProfile'
  | 'Products'
  | 'Orders'
  | 'Analytics'
  | 'Customers'
  | 'Promotions'
  | 'CompanyProfile'
  | 'Employees'
  | 'Licenses'
  | 'Metrics'
  | 'CommunityInsights'
  | 'Releases'
  | 'Reports'
  | 'Validations'
  | 'Variants'
  | 'Users'
  | 'Collections'
  | 'Achievements'
  | 'Audit'
  | 'Roles'
  | 'Permissions'
  | 'Health'
  | 'Wallet'
  | 'Settings';

export interface RolePermissions {
  tabs: MenuTab[];
  canCreateCollection: boolean;
  canSellItems: boolean;
  canAccessStore: boolean;
  canManageTeam: boolean;
  canAccessAdmin: boolean;
  canViewAnalytics: boolean;
  canAccessTrading: boolean;
  canAccessSocial: boolean;
  features: string[];
}

export const ROLE_PERMISSIONS: Record<Role, RolePermissions> = {
  [Role.COLLECTOR]: {
    tabs: [
      'Home',
      'MyCollections',
      'MyItems',
      'MyShowcase',
      'PublicShowcase',
      'Wishlist',
      'Offers',
      'Wiki',
      'Votations',
      'Suggest',
      'Discover',
      'Clans',
      'Conversations',
      'Dashboard',
      'Search',
      'Wallet',
      'Reputation',
      'Profile',
      'Notifications',
    ],
    canCreateCollection: true,
    canSellItems: false,
    canAccessStore: false,
    canManageTeam: false,
    canAccessAdmin: false,
    canViewAnalytics: false,
    canAccessTrading: false,
    canAccessSocial: true,
    features: [
      'view_collections',
      'create_collection',
      'add_items',
      'view_showcase',
      'view_profile',
      'view_social',
    ],
  },

  [Role.SELLER]: {
    tabs: ['Home', 'Dashboard', 'Items', 'MyCollections', 'MyShowcase', 'PublicShowcase', 'Reputation', 'Offers', 'Trades', 'Transactions', 'Search', 'Notifications', 'Profile', 'Settings'],
    canCreateCollection: true,
    canSellItems: true,
    canAccessStore: false,
    canManageTeam: false,
    canAccessAdmin: false,
    canViewAnalytics: true,
    canAccessTrading: true,
    canAccessSocial: true,
    features: [
      'view_collections',
      'create_collection',
      'add_items',
      'sell_items',
      'view_inventory',
      'view_analytics',
      'view_showcase',
      'view_profile',
      'trading',
      'view_social',
    ],
  },

  [Role.COMMERCE]: {
    tabs: ['Home', 'Dashboard', 'Items', 'MyCollections', 'MyShowcase', 'CommerceProfile', 'PublicShowcase', 'Products', 'Trades', 'Orders', 'Analytics', 'Customers', 'Promotions', 'Search', 'Profile'],
    canCreateCollection: true,
    canSellItems: true,
    canAccessStore: true,
    canManageTeam: false,
    canAccessAdmin: false,
    canViewAnalytics: true,
    canAccessTrading: true,
    canAccessSocial: true,
    features: [
      'view_collections',
      'create_collection',
      'add_items',
      'sell_items',
      'manage_store',
      'view_inventory',
      'view_analytics',
      'view_showcase',
      'view_profile',
      'trading',
      'view_social',
    ],
  },

  [Role.COMPANY]: {
    tabs: ['Home', 'Dashboard', 'CompanyProfile', 'Employees', 'Items', 'MyCollections', 'MyShowcase', 'Licenses', 'Metrics', 'CommunityInsights', 'Releases', 'Reports', 'Validations', 'Variants', 'Notifications'],
    canCreateCollection: true,
    canSellItems: true,
    canAccessStore: true,
    canManageTeam: true,
    canAccessAdmin: false,
    canViewAnalytics: true,
    canAccessTrading: true,
    canAccessSocial: true,
    features: [
      'view_collections',
      'create_collection',
      'add_items',
      'sell_items',
      'manage_store',
      'manage_team',
      'view_inventory',
      'view_analytics',
      'view_showcase',
      'view_profile',
      'trading',
      'view_social',
    ],
  },

  [Role.SYSTEM]: {
    tabs: ['Home', 'Users', 'Collections', 'Items', 'Transactions', 'Votations', 'Achievements', 'Metrics', 'Audit', 'Notifications', 'Roles', 'Permissions', 'Reports', 'Health', 'Search'],
    canCreateCollection: true,
    canSellItems: true,
    canAccessStore: true,
    canManageTeam: true,
    canAccessAdmin: true,
    canViewAnalytics: true,
    canAccessTrading: true,
    canAccessSocial: true,
    features: [
      'view_collections',
      'create_collection',
      'add_items',
      'sell_items',
      'manage_store',
      'manage_team',
      'view_inventory',
      'view_analytics',
      'view_showcase',
      'view_profile',
      'trading',
      'view_social',
      'admin_panel',
      'manage_users',
      'manage_transactions',
    ],
  },
};

/**
 * Hook para obtener permisos del usuario actual
 */
export function getPermissionsForRole(role: Role): RolePermissions {
  return ROLE_PERMISSIONS[role] || ROLE_PERMISSIONS[Role.COLLECTOR];
}

/**
 * Verificar si un rol tiene acceso a una característica
 */
export function hasFeature(role: Role, feature: string): boolean {
  const permissions = getPermissionsForRole(role);
  return permissions.features.includes(feature);
}

/**
 * Verificar si un rol puede ver una tab
 */
export function canViewTab(role: Role, tab: MenuTab): boolean {
  const permissions = getPermissionsForRole(role);
  return permissions.tabs.includes(tab);
}
