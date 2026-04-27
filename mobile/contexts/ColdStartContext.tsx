/**
 * Cold-start UX layer.
 *
 * Problem: Render free-tier services sleep after ~15 min of inactivity.
 * The first request after spin-down takes 30-60s to get a response.
 * The HTTP client already absorbs this via a 90s timeout + retries — but
 * 30s of silent spinner feels like the app froze.
 *
 * Solution: wrap long-running network calls with `track()` and show a
 * premium overlay after TRIGGER_MS so the user KNOWS what's happening
 * ("Preparando el servidor...") instead of staring at a blank spinner.
 *
 * Threshold: 2500ms — fast enough that the overlay appears before the
 * user thinks something broke, slow enough to never flash on healthy
 * requests (~200-500ms round-trip).
 */

import React, {
  ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';

const TRIGGER_MS = 2500;

type Ctx = {
  /** Wrap a network promise so the cold-start overlay appears after TRIGGER_MS. */
  track: <T>(fn: () => Promise<T>, label?: string) => Promise<T>;
  /** Active label (for overlay copy). Last wins. */
  activeLabel: string | null;
  /** Overlay visibility. True while any tracked call has exceeded TRIGGER_MS. */
  visible: boolean;
};

const ColdStartContext = createContext<Ctx | null>(null);

export function ColdStartProvider({ children }: { children: ReactNode }) {
  const [activeCount, setActiveCount] = useState(0);
  const [visible, setVisible] = useState(false);
  const [activeLabel, setActiveLabel] = useState<string | null>(null);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastLabelRef = useRef<string | null>(null);

  useEffect(() => {
    if (activeCount > 0) {
      if (timerRef.current) clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => {
        setVisible(true);
        setActiveLabel(lastLabelRef.current);
      }, TRIGGER_MS);
    } else {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setVisible(false);
      setActiveLabel(null);
    }
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [activeCount]);

  const track = useCallback(async <T,>(fn: () => Promise<T>, label?: string): Promise<T> => {
    if (label) lastLabelRef.current = label;
    setActiveCount((c) => c + 1);
    try {
      return await fn();
    } finally {
      setActiveCount((c) => Math.max(0, c - 1));
    }
  }, []);

  const value = useMemo<Ctx>(() => ({ track, activeLabel, visible }), [track, activeLabel, visible]);
  return <ColdStartContext.Provider value={value}>{children}</ColdStartContext.Provider>;
}

export function useColdStart(): Ctx {
  const ctx = useContext(ColdStartContext);
  if (!ctx) {
    // Graceful no-op if provider is missing (tests, isolated screens).
    return {
      track: async (fn) => fn(),
      activeLabel: null,
      visible: false,
    };
  }
  return ctx;
}
