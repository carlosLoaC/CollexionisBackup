import { createContext, useContext, useMemo, useState } from 'react';

export type CollectionItemsViewMode = 'list' | 'card' | 'checklist';

type CollectionItemsViewModeContextValue = {
  viewMode: CollectionItemsViewMode;
  setViewMode: (mode: CollectionItemsViewMode) => void;
};

const CollectionItemsViewModeContext = createContext<CollectionItemsViewModeContextValue | undefined>(undefined);

export function CollectionItemsViewModeProvider({ children }: { children: React.ReactNode }) {
  const [viewMode, setViewMode] = useState<CollectionItemsViewMode>('list');

  const value = useMemo(
    () => ({
      viewMode,
      setViewMode,
    }),
    [viewMode]
  );

  return <CollectionItemsViewModeContext.Provider value={value}>{children}</CollectionItemsViewModeContext.Provider>;
}

export function useCollectionItemsViewMode() {
  const context = useContext(CollectionItemsViewModeContext);
  if (!context) {
    throw new Error('useCollectionItemsViewMode must be used inside CollectionItemsViewModeProvider');
  }
  return context;
}
