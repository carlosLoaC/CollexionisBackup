'use client';

import { useAuth } from '@/hooks/useAuth';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

interface ProtectedRouteProviderProps {
  children: React.ReactNode;
  requiredRole?: string;
  requiredPermissions?: string[];
}

/**
 * Componente protector de rutas que verifica autenticación y autorización
 * Sigue las mejores prácticas de seguridad:
 * - Valida que el usuario esté autenticado
 * - Valida roles y permisos
 * - Maneja casos de carga y error
 * - Previene acceso no autorizado
 */
export function ProtectedRouteProvider({
  children,
  requiredRole,
  requiredPermissions = [],
}: ProtectedRouteProviderProps) {
  const router = useRouter();
  const { user, loading, hasRole, hasPermission } = useAuth();
  const [isAuthorized, setIsAuthorized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    console.log('[ProtectedRouteProvider] Estado:', {
      loading,
      hasUser: !!user,
      userEmail: user?.email,
      userRole: user?.role,
    });

    // Mientras está cargando, no hacer nada
    if (loading) {
      console.log('[ProtectedRouteProvider] 📋 Cargando contexto de autenticación...');
      return;
    }

    // Si no hay usuario, redirigir al login
    if (!user) {
      console.warn('[ProtectedRouteProvider] ❌ No hay usuario autenticado');
      // Login está embebido en /beta (no mostrar pantalla de error)
      router.replace('/beta');
      return;
    }

    // Verificar rol requerido
    if (requiredRole && !hasRole(requiredRole)) {
      console.warn('[ProtectedRouteProvider] ❌ Usuario no tiene el rol requerido:', {
        required: requiredRole,
        actual: user.role,
      });
      setError(`Necesitas el rol de "${requiredRole}" para acceder aquí`);
      router.push('/');
      return;
    }

    // Verificar permisos requeridos
    const missingPermissions = requiredPermissions.filter(p => !hasPermission(p));
    if (missingPermissions.length > 0) {
      console.warn('[ProtectedRouteProvider] ❌ Faltan permisos:', missingPermissions);
      setError(`No tienes los permisos necesarios: ${missingPermissions.join(', ')}`);
      router.push('/');
      return;
    }

    // Usuario está autorizado
    console.log('[ProtectedRouteProvider] ✅ Usuario autorizado');
    setIsAuthorized(true);
  }, [user, loading, requiredRole, requiredPermissions, hasRole, hasPermission, router]);

  // Mientras carga, mostrar loader
  if (loading) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background">
        <div className="space-y-4 text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary mx-auto"></div>
          <p className="text-muted-foreground">Verificando tu acceso...</p>
        </div>
      </div>
    );
  }

  // Si hay error, mostrar mensaje
  if (error) {
    return (
      <div className="h-screen w-screen flex items-center justify-center bg-background">
        <div className="space-y-4 text-center max-w-md">
          <div className="text-4xl">🔒</div>
          <h1 className="text-2xl font-bold text-destructive">Acceso denegado</h1>
          <p className="text-muted-foreground">{error}</p>
          <button
            onClick={() => router.push('/')}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:bg-primary/90 transition-colors"
          >
            Volver a inicio
          </button>
        </div>
      </div>
    );
  }

  // Si está autorizado, renderizar contenido
  if (isAuthorized) {
    return <>{children}</>;
  }

  // Fallback (nunca debería llegar aquí)
  return null;
}
