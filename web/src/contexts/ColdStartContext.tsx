'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';

/**
 * ColdStart provider — web counterpart of the mobile ColdStartContext.
 *
 * Strategy:
 * - Wrap any long-running API call with `track(promiseFactory, label)`.
 * - After `TRIGGER_MS` of at least one tracked request being in flight,
 *   `visible` flips to true so `<ColdStartOverlay />` can render a
 *   non-blocking pill explaining to the user that the Render free-tier
 *   service is waking up (cold-start ~60s).
 * - Counter-based so multiple overlapping calls share one overlay.
 *
 * Mirrors the mobile implementation so UX is identical across platforms.
 */

const TRIGGER_MS = 2500;

type Ctx = {
  track: <T>(fn: () => Promise<T>, label?: string) => Promise<T>;
  visible: boolean;
  activeLabel: string | null;
};

const ColdStartContext = createContext<Ctx | null>(null);

export function ColdStartProvider({ children }: { children: React.ReactNode }) {
  const [visible, setVisible] = useState(false);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const activeCount = useRef(0);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearTimer = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
  }, []);

  const track = useCallback(<T,>(fn: () => Promise<T>, label?: string): Promise<T> => {
    activeCount.current += 1;
    if (label) setActiveLabel(label);
    if (!timerRef.current) {
      timerRef.current = setTimeout(() => {
        if (activeCount.current > 0) setVisible(true);
      }, TRIGGER_MS);
    }
    const done = () => {
      activeCount.current = Math.max(0, activeCount.current - 1);
      if (activeCount.current === 0) {
        clearTimer();
        setVisible(false);
        setActiveLabel(null);
      }
    };
    return fn().then(
      (value) => {
        done();
        return value;
      },
      (err) => {
        done();
        throw err;
      },
    );
  }, [clearTimer]);

  useEffect(() => () => clearTimer(), [clearTimer]);

  const value = useMemo<Ctx>(() => ({ track, visible, activeLabel }), [track, visible, activeLabel]);

  return <ColdStartContext.Provider value={value}>{children}</ColdStartContext.Provider>;
}

/**
 * Graceful no-op fallback when the provider is absent (SSR, Storybook, tests)
 * so call-sites never have to check for it.
 */
export function useColdStart(): Ctx {
  const ctx = useContext(ColdStartContext);
  if (ctx) return ctx;
  return {
    track: <T,>(fn: () => Promise<T>) => fn(),
    visible: false,
    activeLabel: null,
  };
}
