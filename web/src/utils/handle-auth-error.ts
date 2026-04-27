'use client';

import { HttpError } from '@collexionis/lib';

/**
 * Detecta si un error es autenticación fallida (401) y redirige a login
 * @returns true si fue 401 y se redirigió, false si fue otro error
 */
export function handleAuthError(error: unknown): boolean {
  if (error instanceof HttpError && error.statusCode === 401) {
    // Redirigir a home (login está en /beta) con hash para scrollear al panel de auth
    if (typeof window !== 'undefined') {
      const currentPath = window.location.pathname;
      window.location.href = `/beta#auth-panel?redirect=${encodeURIComponent(currentPath)}`;
    }
    return true;
  }
  return false;
}
