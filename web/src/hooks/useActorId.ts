'use client';

import { useActor } from '@/contexts/ActorContext';

/**
 * Hook que expone actorId y authUserId desde ActorContext.
 *
 * IMPORTANTE: No hace fetch propio. Lee del ActorContext que es la ÚNICA
 * fuente de verdad de autenticación en la app. Esto previene:
 * - Race conditions de múltiples fetches simultáneos
 * - NetworkErrors por competencia de requests
 * - Inconsistencias de datos
 *
 * ActorContext se hidrata UNA SOLA VEZ en el Provider raíz
 */
export function useActorId(): {
  actorId: string | null;
  authUserId: string | null;
  isLoading: boolean;
} {
  const { activeActor, authUserId, isLoading } = useActor();

  // El actorId está en activeActor.id
  const actorId = activeActor?.id || null;

  return {
    actorId,
    authUserId,
    isLoading
  };
}
