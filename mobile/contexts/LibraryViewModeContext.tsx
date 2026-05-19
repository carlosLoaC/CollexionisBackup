import { createContext, useContext, useMemo, useState } from 'react';

type LibraryViewMode = 'card' | 'list';

interface LibraryViewModeContextValue {
  viewMode: LibraryViewMode;
  setViewMode: (mode: LibraryViewMode) => void;
}

const LibraryViewModeContext = createContext<LibraryViewModeContextValue | undefined>(undefined);

export function LibraryViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewMode] = useState<LibraryViewMode>('card');

  const value = useMemo(
    () => ({
      viewMode,
      setViewMode,
    }),
    [viewMode]
  );

  return <LibraryViewModeContext.Provider value={value}>{children}</LibraryViewModeContext.Provider>;
}

export function useLibraryViewMode() {
  const context = useContext(LibraryViewModeContext);
  if (!context) {
    throw new Error('useLibraryViewMode must be used within LibraryViewModeProvider');
  }
  return context;
}
