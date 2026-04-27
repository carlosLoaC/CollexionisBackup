import { createContext, useContext, useMemo, useState } from 'react';

export type MyItemsViewMode = 'list' | 'card' | 'checklist';

type MyItemsViewModeContextValue = {
  viewMode: MyItemsViewMode;
  setViewMode: (mode: MyItemsViewMode) => void;
};

const MyItemsViewModeContext = createContext<MyItemsViewModeContextValue | undefined>(undefined);

export function MyItemsViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewMode] = useState<MyItemsViewMode>('list');

  const value = useMemo(
    () => ({
      viewMode,
      setViewMode,
    }),
    [viewMode]
  );

  return <MyItemsViewModeContext.Provider value={value}>{children}</MyItemsViewModeContext.Provider>;
}

export function useMyItemsViewMode() {
  const context = useContext(MyItemsViewModeContext);
  if (!context) {
    throw new Error('useMyItemsViewMode must be used inside MyItemsViewModeProvider');
  }
  return context;
}
