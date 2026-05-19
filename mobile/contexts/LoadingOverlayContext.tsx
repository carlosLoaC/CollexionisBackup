import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

/**
 * Reglas globales de coherencia visual del loader (status premium):
 *
 *  - MIN_SHOW_DELAY: si la solicitud termina antes de este tiempo, el
 *    loader NUNCA se mostró → no hay flash. Las cargas instantáneas no
 *    interrumpen al usuario.
 *  - MIN_VISIBLE_DURATION: una vez que el loader sí se mostró, permanece
 *    como mínimo este tiempo. Evita el "parpadeo" de aparecer y
 *    desaparecer en menos de un blink.
 *  - HIDE_LEAD_GAP: pequeño respiro entre que el loader desaparece y
 *    el contenido se monta (combina con el mount-fade de TabScreen para
 *    que no se vea solapamiento).
 *
 * Se exponen vía contexto para poder ajustarse globalmente y mantener
 * la cadencia consistente en toda la app.
 */
const MIN_SHOW_DELAY = 220;
const MIN_VISIBLE_DURATION = 360;
const HIDE_LEAD_GAP = 80;

type LoadingOverlayContextValue = {
  /** Live count of show() requests in flight. */
  activeCount: number;
  /** True only when the overlay is actually painted on screen. */
  visible: boolean;
  show: () => void;
  hide: () => void;
};

const LoadingOverlayContext = createContext<LoadingOverlayContextValue | undefined>(undefined);

export function LoadingOverlayProvider({ children }: { children: ReactNode }) {
  const [activeCount, setActiveCount] = useState(0);
  const [visible, setVisible] = useState(false);

  const showTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownAtRef = useRef<number | null>(null);
  const activeCountRef = useRef(0);

  const clearShowTimer = useCallback(() => {
    if (showTimerRef.current) {
      clearTimeout(showTimerRef.current);
      showTimerRef.current = null;
    }
  }, []);
  const clearHideTimer = useCallback(() => {
    if (hideTimerRef.current) {
      clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
  }, []);

  // Reconcile the visible state whenever activeCount changes.
  useEffect(() => {
    activeCountRef.current = activeCount;

    if (activeCount > 0) {
      // Cancel any pending hide. If we're already visible, stay so.
      clearHideTimer();
      if (visible) return;
      // Schedule the actual show after MIN_SHOW_DELAY. If the request
      // resolves before the timer fires, the loader simply never shows.
      if (!showTimerRef.current) {
        showTimerRef.current = setTimeout(() => {
          showTimerRef.current = null;
          if (activeCountRef.current > 0) {
            shownAtRef.current = Date.now();
            setVisible(true);
          }
        }, MIN_SHOW_DELAY);
      }
      return;
    }

    // activeCount === 0
    clearShowTimer();
    if (!visible) return;

    const shownAt = shownAtRef.current ?? Date.now();
    const elapsed = Date.now() - shownAt;
    const remaining = Math.max(0, MIN_VISIBLE_DURATION - elapsed);
    const totalDelay = remaining + HIDE_LEAD_GAP;

    if (totalDelay <= 0) {
      shownAtRef.current = null;
      setVisible(false);
      return;
    }
    hideTimerRef.current = setTimeout(() => {
      hideTimerRef.current = null;
      if (activeCountRef.current === 0) {
        shownAtRef.current = null;
        setVisible(false);
      }
    }, totalDelay);
  }, [activeCount, visible, clearHideTimer, clearShowTimer]);

  useEffect(() => () => {
    clearShowTimer();
    clearHideTimer();
  }, [clearHideTimer, clearShowTimer]);

  const show = useCallback(() => {
    setActiveCount((prev) => prev + 1);
  }, []);

  const hide = useCallback(() => {
    setActiveCount((prev) => Math.max(0, prev - 1));
  }, []);

  const value = useMemo(
    () => ({ activeCount, visible, show, hide }),
    [activeCount, visible, show, hide],
  );

  return <LoadingOverlayContext.Provider value={value}>{children}</LoadingOverlayContext.Provider>;
}

export function useLoadingOverlay() {
  const context = useContext(LoadingOverlayContext);
  if (!context) {
    throw new Error('useLoadingOverlay must be used within LoadingOverlayProvider');
  }
  return context;
}
