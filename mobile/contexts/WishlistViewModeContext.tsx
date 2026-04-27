import { createContext, useContext, useMemo, useState } from 'react';

type WishlistViewMode = 'card' | 'list';

interface WishlistViewModeContextValue {
  viewMode: WishlistViewMode;
  setViewMode: (mode: WishlistViewMode) => void;
}

const WishlistViewModeContext = createContext<WishlistViewModeContextValue | undefined>(undefined);

export function WishlistViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewMode] = useState<WishlistViewMode>('card');

  const value = useMemo(
    () => ({
      viewMode,
      setViewMode,
    }),
    [viewMode]
  );

  return <WishlistViewModeContext.Provider value={value}>{children}</WishlistViewModeContext.Provider>;
}

export function useWishlistViewMode() {
  const context = useContext(WishlistViewModeContext);
  if (!context) {
    throw new Error('useWishlistViewMode must be used within WishlistViewModeProvider');
  }
  return context;
}
