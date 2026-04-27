/**
 * useAuth Hook - Simple auth state management
 * Works with contexts/AuthContext.tsx
 */

'use client';

import { AuthContext } from '@/contexts/ActorContext';
import { getRedirectPathByRole } from '@/utils/auth-utils';
import { useRouter } from 'next/navigation';
import { useContext } from 'react';

export function useAuth() {
  const context = useContext(AuthContext);
  const router = useRouter();

  const logAuth = (label: string, payload?: unknown) => {
    if (process.env.NODE_ENV !== 'development') return;
    if (payload === undefined) {
      console.log(`[auth] ${label}`);
      return;
    }
    console.log(`[auth] ${label}`, payload);
  };

  const redactAuth = (payload: any) => {
    if (!payload || typeof payload !== 'object') return payload;
    const clone = JSON.parse(JSON.stringify(payload));
    if (clone?.session) {
      clone.session.access_token = undefined;
      clone.session.refresh_token = undefined;
    }
    if (clone?.access_token) clone.access_token = undefined;
    if (clone?.refresh_token) clone.refresh_token = undefined;
    if (clone?.token) clone.token = undefined;
    return clone;
  };

  if (!context) {
    throw new Error('useAuth must be used within AuthProvider');
  }

  // Backward compatibility: provide user-like interface
  return {
    ...context,
    // Aliases for backward compatibility
    user: context.activeActor,
    loading: context.isLoading,
    // Additional helpers
    signIn: async (email: string, password: string) => {
      try {
        logAuth('signin request', { email });
        const response = await fetch('/api/auth/individual/auth/signin', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email, password }),
          credentials: 'include',
        });

        logAuth('signin response', { status: response.status, ok: response.ok });

        if (!response.ok) {
          const contentType = response.headers.get('content-type') || '';
          let message = 'Login failed';

          if (contentType.includes('application/json')) {
            const body = await response.json().catch(() => null);
            message =
              (typeof body?.message === 'string' && body.message) ||
              (typeof body?.error === 'string' && body.error) ||
              message;
          } else {
            const text = await response.text().catch(() => '');
            if (text) message = text;
          }

          throw new Error(message);
        }

        const data = await response.json();

        logAuth('signin payload', redactAuth(data));

        // Set active actor from context
        const personal = data?.personal;
        if (personal) {
          const profile = personal?.profile;
          context.setActiveActor({
            id: personal.actorId,
            type: personal.actorType || 'INDIVIDUAL',
            status: personal.status || 'active',
            role: personal.role || 'COLLECTOR',
            email: profile?.email || email,
            username: profile?.username,
            name: profile?.displayName,
          });
        }

        // Redirigir según role
        const redirectPath = getRedirectPathByRole(personal?.role);
        router.push(redirectPath);
      } catch (error) {
        console.error('[useAuth] signIn error:', error);
        throw error;
      }
    },
    signOut: () => {
      // Best-effort revoke in backend via BFF (clears HttpOnly cookie server-side)
      try {
        void fetch('/api/auth/individual/auth/signout', {
          method: 'POST',
          credentials: 'include',
        }).catch(() => undefined);
      } catch {}

      context.setActiveActor(null);
      router.replace('/beta');
    },
    /**
     * Auto-login después de verificación de email exitosa
     * Usado por VerificationForm después de verificar código
     *
     * Seguridad:
     * - Solo llamado después de verificación exitosa en backend
     * - Session token ya fue validado por servidor
     * - Auto-login es estándar de industria (Google, Microsoft, GitHub)
     */
    signInWithVerification: (verificationResponse: any) => {
      try {
        logAuth('signin verify payload', redactAuth(verificationResponse));
        const data = verificationResponse;

        // Set active actor from context
        const personal = data?.personal;
        if (personal) {
          const profile = personal?.profile;
          context.setActiveActor({
            id: personal.actorId,
            type: personal.actorType || 'INDIVIDUAL',
            status: personal.status || 'active',
            role: personal.role || 'COLLECTOR',
            email: profile?.email || personal.email,
            username: profile?.username,
            name: profile?.displayName,
          });
        }

        // Redirigir según role
        const redirectPath = getRedirectPathByRole(personal?.role);
        router.push(redirectPath);
      } catch (error) {
        console.error('[useAuth] signInWithVerification error:', error);
        throw error;
      }
    },
    hasRole: (role: string) => {
      return (context.activeActor?.role || '').toUpperCase() === role.toUpperCase();
    },
    hasPermission: (permission: string) => {
      // Implementar lógica de permisos si es necesario
      return true;
    },
  };
}
