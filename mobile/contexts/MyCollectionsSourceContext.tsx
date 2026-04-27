import { createContext, useContext, useMemo, useState } from 'react';

type MyCollectionsSource = 'collections' | 'wishlist';

interface MyCollectionsSourceContextValue {
  source: MyCollectionsSource;
  setSource: (source: MyCollectionsSource) => void;
  toggleSource: () => void;
}

const MyCollectionsSourceContext = createContext<MyCollectionsSourceContextValue | undefined>(undefined);

export function MyCollectionsSourceProvider({ children }: { children: React.ReactNode }) {
  const [source, setSource] = useState<MyCollectionsSource>('collections');

  const value = useMemo(
    () => ({
      source,
      setSource,
      toggleSource: () => setSource((prev) => (prev === 'collections' ? 'wishlist' : 'collections')),
    }),
    [source]
  );

  return <MyCollectionsSourceContext.Provider value={value}>{children}</MyCollectionsSourceContext.Provider>;
}

export function useMyCollectionsSource() {
  const context = useContext(MyCollectionsSourceContext);
  if (!context) {
    throw new Error('useMyCollectionsSource must be used within MyCollectionsSourceProvider');
  }
  return context;
}
