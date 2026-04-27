/**
 * Contexto de Actor Activo
 * Gestiona qué actor está activo para el usuario autenticado
 *
 * Los actores son: Collector, Seller, Commerce, Company, Admin
 */

'use client';

import { createContext, useContext, useEffect, useState } from 'react';

/**
 * Representa un actor (rol) del usuario
 */
export interface Actor {
  id: string;
  type: string; // collector, seller, commerce, company, admin
  status: string; // active, inactive, pending
  name?: string | null;
  role?: string;
  displayRole?: string; // Backward compatibility
  actorUserStatus?: string;
  email?: string; // Backward compatibility
  username?: string; // Backward compatibility
}

/**
 * Context para gestionar el actor activo
 */
interface ActorContextType {
  activeActor: Actor | null;
  setActiveActor: React.Dispatch<React.SetStateAction<Actor | null>>;
  actors: Actor[];
  isLoading: boolean;
  authUserId: string | null;
}

export const AuthContext = createContext<ActorContextType | undefined>(undefined);

/**
 * Provider de Actor
 *
 * IMPORTANTE: La hidratación en background (focus/visibility) es SILENCIOSA.
 * Solo se marca loading=true en la hidratación inicial, nunca en updates de background.
 * Esto previene parpadeos visuales y cambios de estado que rompen la UX.
 */
export function ActorProvider({ children }: { children: React.ReactNode }) {
  const [activeActor, setActiveActor] = useState<Actor | null>(null);
  const [actors, setActors] = useState<Actor[]>([]);
  const [loading, setLoading] = useState(true);
  const [isInitialLoad, setIsInitialLoad] = useState(true);
  const [authUserId, setAuthUserId] = useState<string | null>(null);
  const [backgroundRefreshTrigger, setBackgroundRefreshTrigger] = useState(0);

  useEffect(() => {
    let isMounted = true;
    let abortController: AbortController | null = null;
    let lastRequestTimestamp = 0;

    // Determinar si es background refresh o inicial basado en el estado
    const isBackground = !isInitialLoad;

    const hydrate = async () => {
      try {
        const currentRequestTimestamp = Date.now();
        lastRequestTimestamp = currentRequestTimestamp;

        if (abortController) {
          abortController.abort();
        }
        abortController = new AbortController();
        const signal = abortController.signal;

        // Solo loguear la inicialización
        if (isInitialLoad) {
          console.log('[ActorContext] 🔄 Initial hydration...');
        }
        // Los refreshes de background son SILENCIOSOS

        const res = await fetch('/api/auth/individual/auth/context', {
          method: 'GET',
          cache: 'no-store',
          credentials: 'include',
          signal,
        });

        if (lastRequestTimestamp !== currentRequestTimestamp) {
          return;
        }

        if (!res.ok) {
          if (isInitialLoad) {
            console.warn('[ActorContext] ❌ /auth/context failed with status', res.status);
          }
          if (isMounted && lastRequestTimestamp === currentRequestTimestamp) {
            setActiveActor(null);
            setActors([]);
            setAuthUserId(null);
            if (isInitialLoad) {
              setLoading(false);
              setIsInitialLoad(false);
            }
          }
          return;
        }

        const data = await res.json().catch(() => null);
        const personal = data?.personal;

        if (!personal?.actorId) {
          if (isInitialLoad) {
            console.warn('[ActorContext] ❌ No actorId in response');
          }
          if (isMounted && lastRequestTimestamp === currentRequestTimestamp) {
            setActiveActor(null);
            setActors([]);
            setAuthUserId(null);
            if (isInitialLoad) {
              setLoading(false);
              setIsInitialLoad(false);
            }
          }
          return;
        }

        let profile = personal?.profile;
        let resolvedAuthUserId: string | null =
          personal?.userId ||
          personal?.UserId ||
          personal?.authUserId ||
          personal?.AuthUserId ||
          null;

        // Fetch /auth/me en paralelo
        try {
          const meRes = await fetch('/api/auth/individual/auth/me', {
            method: 'GET',
            cache: 'no-store',
            credentials: 'include',
            signal,
          });

          if (lastRequestTimestamp !== currentRequestTimestamp) {
            return;
          }

          if (meRes.ok) {
            const meData = await meRes.json().catch(() => null);
            if (meData?.user_metadata) {
              const meProfile = {
                displayName: meData.user_metadata?.displayName,
                username: meData.user_metadata?.username,
                email: meData.email,
              };
              profile = { ...profile, ...meProfile };
            }

            if (!resolvedAuthUserId) {
              resolvedAuthUserId =
                meData?.id ||
                meData?.userId ||
                meData?.user?.id ||
                meData?.sub ||
                null;
            }
          }
        } catch (e) {
          if (!(e instanceof DOMException && e.name === 'AbortError')) {
            if (isInitialLoad) {
              console.debug('[ActorContext] ℹ️  /auth/me fetch fallback');
            }
          }
        }

        if (!isMounted || lastRequestTimestamp !== currentRequestTimestamp) {
          return;
        }

        const resolvedActor: Actor = {
          id: personal.actorId,
          type: String(personal.actorType || 'INDIVIDUAL').toLowerCase(),
          status: String(personal.status || 'active'),
          role: String(personal.role || 'COLLECTOR'),
          email: profile?.email || personal?.email,
          username: profile?.username,
          name: profile?.displayName,
        };

        if (isInitialLoad) {
          console.log('[ActorContext] ✅ Initial hydration complete:', {
            actorId: personal.actorId,
            role: resolvedActor.role,
            username: resolvedActor.username,
            authUserId: resolvedAuthUserId,
          });
        }

        if (isMounted && lastRequestTimestamp === currentRequestTimestamp) {
          setActiveActor(resolvedActor);
          setActors([resolvedActor]);
          setAuthUserId(resolvedAuthUserId ? String(resolvedAuthUserId) : null);
          if (isInitialLoad) {
            setLoading(false);
            setIsInitialLoad(false);
          }
        }
      } catch (e) {
        if (!(e instanceof DOMException && e.name === 'AbortError')) {
          if (isInitialLoad) {
            console.error('[ActorContext] ❌ Hydration error:', e);
          }
        }
        if (isMounted && isInitialLoad) {
          setAuthUserId(null);
          setLoading(false);
          setIsInitialLoad(false);
        }
      }
    };

    void hydrate();

    return () => {
      isMounted = false;
      if (abortController) {
        abortController.abort();
      }
    };
  }, [backgroundRefreshTrigger]);

  useEffect(() => {
    let debounceTimer: NodeJS.Timeout | null = null;
    const DEBOUNCE_MS = 1000;

    const triggerBackgroundRefresh = () => {
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        // SILENCIOSO: Solo triggerear refresh sin cambiar loading state
        setBackgroundRefreshTrigger((prev) => prev + 1);
      }, DEBOUNCE_MS);
    };

    window.addEventListener('focus', triggerBackgroundRefresh);
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') {
        triggerBackgroundRefresh();
      }
    });

    return () => {
      window.removeEventListener('focus', triggerBackgroundRefresh);
      document.removeEventListener('visibilitychange', triggerBackgroundRefresh);
      if (debounceTimer) clearTimeout(debounceTimer);
    };
  }, []);

  return (
    <AuthContext.Provider
      value={{
        activeActor,
        setActiveActor,
        actors,
        isLoading: loading,
        authUserId,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

/**
 * Hook para usar el contexto de Actor
 */
export function useActor() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useActor debe ser usado dentro de ActorProvider');
  }
  return context;
}
