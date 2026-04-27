import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export type WikiPanel = 'feed' | 'suggest';

type WikiContextValue = {
  activePanel: WikiPanel;
  setActivePanel: (panel: WikiPanel) => void;
  feedQuery: string;
  setFeedQuery: (value: string) => void;
};

const WikiContext = createContext<WikiContextValue | undefined>(undefined);

export function WikiProvider({ children }: { children: ReactNode }) {
  const [activePanel, setActivePanelState] = useState<WikiPanel>('feed');
  const [feedQuery, setFeedQuery] = useState('');

  const value = useMemo(
    () => ({
      activePanel,
      // Use the stable setState directly — no wrapper needed; avoids stale closure.
      setActivePanel: setActivePanelState,
      feedQuery,
      setFeedQuery,
    }),
    [activePanel, feedQuery],
  );

  return <WikiContext.Provider value={value}>{children}</WikiContext.Provider>;
}

export function useWiki() {
  const context = useContext(WikiContext);
  if (!context) {
    throw new Error('useWiki must be used within WikiProvider');
  }
  return context;
}
