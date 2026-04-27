import { createContext, useContext, useMemo, useState } from 'react';

export type ShowcaseViewMode = 'card' | 'list';

type ShowcaseViewModeContextValue = {
  viewMode: ShowcaseViewMode;
  setViewMode: (mode: ShowcaseViewMode) => void;
};

const ShowcaseViewModeContext = createContext<ShowcaseViewModeContextValue | undefined>(undefined);

export function ShowcaseViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewMode] = useState<ShowcaseViewMode>('card');

  const value = useMemo(
    () => ({
      viewMode,
      setViewMode,
    }),
    [viewMode]
  );

  return <ShowcaseViewModeContext.Provider value={value}>{children}</ShowcaseViewModeContext.Provider>;
}

export function useShowcaseViewMode() {
  const context = useContext(ShowcaseViewModeContext);
  if (!context) {
    throw new Error('useShowcaseViewMode must be used inside ShowcaseViewModeProvider');
  }
  return context;
}
