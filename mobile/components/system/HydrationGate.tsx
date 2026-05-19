/**
 * HydrationGate
 * -------------
 * Global anti-flicker primitive for the mobile app.
 *
 * Rule (app-wide, non-negotiable): NEVER render default / placeholder content
 * and then overlay the real values once they arrive. Always:
 *   1. Compute and aggregate every input the surface needs.
 *   2. Decide whether the package is renderable.
 *   3. Only then mount the surface with its final shape.
 *
 * `HydrationGate` makes this rule mechanical. Wrap any block that depends on
 * data resolution (props derived from async stores, animation values that must
 * be parked before mount, identifiers that lag behind state, etc.) and pass
 * the boolean `ready`. While `ready === false` the gate renders `fallback`
 * (default: `null`). It will not let half-built UI bleed through.
 *
 * Usage examples:
 *
 *   <HydrationGate ready={Boolean(item) && !pendingSwap}>
 *     <ItemShowcaseCard {...itemProps} />
 *   </HydrationGate>
 *
 *   <HydrationGate ready={profileLoaded && translationsLoaded} fallback={<ShimmerHeader />}>
 *     <Header user={profile} />
 *   </HydrationGate>
 *
 * `holdFor` lets callers force the gate to stay closed for at least N frames
 * after `ready` becomes true. This is essential for transitions where an
 * Animated.Value has been programmatically reset (setValue) and we need the
 * native driver to commit the parked position before the JS thread mounts the
 * new content.
 */
import React, { useEffect, useRef, useState } from 'react';

export interface HydrationGateProps {
  /** True when every input required by `children` has resolved. */
  ready: boolean;
  /**
   * Optional minimum number of animation frames to keep the gate closed
   * after `ready` flips to true. Default 0. Use 1–2 frames when a native
   * transform/opacity reset must paint before content mounts.
   */
  holdFor?: number;
  /** Content rendered while gate is closed. Default null. */
  fallback?: React.ReactNode;
  children: React.ReactNode;
}

export function HydrationGate({ ready, holdFor = 0, fallback = null, children }: HydrationGateProps) {
  const [open, setOpen] = useState<boolean>(ready && holdFor === 0);
  const pendingRafs = useRef<number[]>([]);

  useEffect(() => {
    // Cancel any pending hold from a previous cycle.
    for (const id of pendingRafs.current) cancelAnimationFrame(id);
    pendingRafs.current = [];

    if (!ready) {
      setOpen(false);
      return;
    }

    if (holdFor <= 0) {
      setOpen(true);
      return;
    }

    // Chain `holdFor` rAFs so the next paint(s) commit any animated value
    // resets before children mount. This is the deterministic way to avoid
    // the "old transform / new content" one-frame flicker on RN.
    let remaining = holdFor;
    const tick = () => {
      remaining -= 1;
      if (remaining <= 0) {
        setOpen(true);
        return;
      }
      const id = requestAnimationFrame(tick);
      pendingRafs.current.push(id);
    };
    const id = requestAnimationFrame(tick);
    pendingRafs.current.push(id);

    return () => {
      for (const cancelId of pendingRafs.current) cancelAnimationFrame(cancelId);
      pendingRafs.current = [];
    };
  }, [ready, holdFor]);

  return <>{open ? children : fallback}</>;
}

export default HydrationGate;
