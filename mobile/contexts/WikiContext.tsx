import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

export type WikiPanel = 'feed' | 'suggest' | 'entity';

export type WikiEntityType =
  | 'collection'
  | 'item'
  | 'itemVersion'
  | 'collectionTag'
  | 'collectionType'
  | 'publisher';

export type WikiEntityFocus = {
  type: WikiEntityType;
  id: string;
};

type WikiContextValue = {
  activePanel: WikiPanel;
  setActivePanel: (panel: WikiPanel) => void;
  feedQuery: string;
  setFeedQuery: (value: string) => void;
  entityFocus: WikiEntityFocus | null;
  /**
   * Open the encyclopedia view for a specific entity. Switches the panel to
   * `entity` automatically.
   */
  openEntity: (focus: WikiEntityFocus) => void;
  /** Clear focus and return to the audit feed. */
  closeEntity: () => void;
};

const WikiContext = createContext<WikiContextValue | undefined>(undefined);

export function WikiProvider({ children }: { children: ReactNode }) {
  const [activePanel, setActivePanelState] = useState<WikiPanel>('feed');
  const [feedQuery, setFeedQuery] = useState('');
  const [entityFocus, setEntityFocus] = useState<WikiEntityFocus | null>(null);

  const value = useMemo<WikiContextValue>(
    () => ({
      activePanel,
      setActivePanel: setActivePanelState,
      feedQuery,
      setFeedQuery,
      entityFocus,
      openEntity: (focus) => {
        setEntityFocus(focus);
        setActivePanelState('entity');
      },
      closeEntity: () => {
        setEntityFocus(null);
        setActivePanelState('feed');
      },
    }),
    [activePanel, feedQuery, entityFocus],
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
