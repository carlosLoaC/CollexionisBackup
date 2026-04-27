import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

type LoadingOverlayContextValue = {
  activeCount: number;
  show: () => void;
  hide: () => void;
};

const LoadingOverlayContext = createContext<LoadingOverlayContextValue | undefined>(undefined);

export function LoadingOverlayProvider({ children }: { children: ReactNode }) {
  const [activeCount, setActiveCount] = useState(0);

  const show = useCallback(() => {
    setActiveCount((prev) => prev + 1);
  }, []);

  const hide = useCallback(() => {
    setActiveCount((prev) => Math.max(0, prev - 1));
  }, []);

  const value = useMemo(
    () => ({
      activeCount,
      show,
      hide,
    }),
    [activeCount, show, hide]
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
