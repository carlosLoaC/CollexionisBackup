import { createContext, useContext, useMemo, useState } from 'react';

type MyCollectionsViewMode = 'card' | 'list';

interface MyCollectionsViewModeContextValue {
  viewMode: MyCollectionsViewMode;
  setViewMode: (mode: MyCollectionsViewMode) => void;
}

const MyCollectionsViewModeContext = createContext<MyCollectionsViewModeContextValue | undefined>(undefined);

export function MyCollectionsViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewMode] = useState<MyCollectionsViewMode>('card');

  const value = useMemo(
    () => ({
      viewMode,
      setViewMode,
    }),
    [viewMode]
  );

  return <MyCollectionsViewModeContext.Provider value={value}>{children}</MyCollectionsViewModeContext.Provider>;
}

export function useMyCollectionsViewMode() {
  const context = useContext(MyCollectionsViewModeContext);
  if (!context) {
    throw new Error('useMyCollectionsViewMode must be used within MyCollectionsViewModeProvider');
  }
  return context;
}
