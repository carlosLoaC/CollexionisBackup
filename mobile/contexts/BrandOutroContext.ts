import { createContext, useContext } from 'react';

/**
 * Post-login outro choreography state.
 *
 * - `idle`    : no outro in flight (default, or post-logout).
 * - `playing` : OLLE→C / IONIS→X / drop-to-menu is running. Scenes must
 *               NOT unmount or navigate while in this state — the outro
 *               overlay covers the transition and we need the underlying
 *               layout to stay frozen so nothing flashes underneath.
 * - `done`    : outro finished. Safe to navigate to `/(tabs)/Home`.
 */
export type BrandOutroPhase = 'idle' | 'playing' | 'done';

export const BrandOutroContext = createContext<BrandOutroPhase>('idle');

export function useBrandOutroPhase(): BrandOutroPhase {
  return useContext(BrandOutroContext);
}
