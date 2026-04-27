import { Role } from '@collexionis/lib';
import { canViewTab, getPermissionsForRole, hasFeature, type MenuTab } from '@/constants/rolePermissions';
import { useAuth } from '@/contexts/AuthContext';
import { useCallback, useMemo } from 'react';

/**
 * Hook para acceder a los permisos del usuario actual
 */
export function useUserPermissions() {
  const { user } = useAuth();
  const role = user?.role ?? Role.COLLECTOR;
  const permissions = useMemo(() => getPermissionsForRole(role), [role]);

  const hasFeatureAccess = useCallback((feature: string) => hasFeature(role, feature), [role]);
  const canViewRoleTab = useCallback((tab: MenuTab | string) => canViewTab(role, tab as MenuTab), [role]);

  return {
    role,
    permissions,
    hasFeature: hasFeatureAccess,
    canViewTab: canViewRoleTab,
  };
}

/**
 * Hook para verificar si un usuario puede ejecutar una acción específica
 */
export function useCanPerform(action: string): boolean {
  const { hasFeature } = useUserPermissions();
  return hasFeature(action);
}
