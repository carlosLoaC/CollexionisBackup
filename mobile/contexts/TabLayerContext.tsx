import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Animated, useWindowDimensions } from 'react-native';

export interface TabLayerMetrics {
  screenHeight: number;
  headerHeight: number;
  contentTopInset: number;
  explorerHeight: number;
  menuHeight: number;
  explorerStartRatio: number;
  explorerEndRatio: number;
  /** Live visual height of the menu including expanded extra rows during animation */
  menuVisualHeight: number;
  /** Live expansion progress of menu: 0 collapsed, 1 fully expanded */
  menuExpandProgress: number;
  /** Stable collapsed visual height actually occupied by the menu row + safe inset */
  menuCollapsedVisualHeight: number;
  /** Extra visual height added by expanded rows */
  menuExtraHeight: number;
  /** Shared animated progress for fluid cross-layer menu coupling */
  menuProgressValue: Animated.Value;
  /** Shared animated live safe-area height for the bottom tab layer */
  menuVisualHeightValue: Animated.Value;
  headerOverlayContent: ReactNode | null;
  /** Returns the highest-priority overlay registered for the given active tab key. */
  getHeaderOverlayForTab: (activeTabKey: string) => ReactNode | null;
  /** Returns true iff at least one overlay is registered for the given tab key
   *  (or a tab-agnostic overlay exists). Used by the tab-fade gate so the body
   *  never paints before the tab's header has registered its final shape. */
  hasHeaderOverlayForTab: (activeTabKey: string) => boolean;
  setHeaderOverlayContent: (content: ReactNode | null, ownerId: string, priorityOrOptions?: number | { priority?: number; tabKey?: string | null }) => void;
  clearHeaderOverlayContent: (ownerId: string) => void;
  setMenuVisualHeight: (h: number) => void;
  setMenuExpandProgress: (p: number) => void;
  setMenuCollapsedVisualHeight: (h: number) => void;
  setMenuExtraHeight: (h: number) => void;
  /** Global flag: when true, AppTabMenu hides itself. Used by screens
   *  that open fullscreen overlays (negotiation sheet, etc.) so two
   *  competing menus are never visible at the same time. */
  menuHidden: boolean;
  setMenuHidden: (hidden: boolean) => void;
}

const HEADER_RATIO = 0.175;
const MENU_RATIO = 0.15;
const CONTENT_SAFE_RATIO = 0.10;

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

const TabLayerContext = createContext<TabLayerMetrics | undefined>(undefined);

export function TabLayerProvider({ children }: { children: React.ReactNode }) {
  const { height } = useWindowDimensions();
  const menuProgressValue = useRef(new Animated.Value(0)).current;
  const menuVisualHeightValue = useRef(new Animated.Value(Math.max(1, height) * MENU_RATIO)).current;

  const metrics = useMemo(() => {
    const safeHeight = Math.max(1, height);
    const headerHeight = clamp(safeHeight * HEADER_RATIO, 88, 168);
    const menuHeight = clamp(safeHeight * MENU_RATIO, 64, 132);
    const explorerHeight = Math.max(0, safeHeight - headerHeight - menuHeight);
    // The transparent top safe zone for content is fixed to ~10% so
    // cards don't start too low and remains visually balanced with the
    // lower transparent zone.
    const contentTopInset = clamp(safeHeight * CONTENT_SAFE_RATIO, 56, 110);
    const explorerStartRatio = headerHeight / safeHeight;
    const explorerEndRatio = (headerHeight + explorerHeight) / safeHeight;

    return {
      screenHeight: safeHeight,
      headerHeight,
      contentTopInset,
      explorerHeight,
      menuHeight,
      explorerStartRatio,
      explorerEndRatio,
    };
  }, [height]);

  const [menuVisualHeight, setMenuVisualHeight] = useState(metrics.menuHeight);
  const [menuExpandProgress, setMenuExpandProgress] = useState(0);
  const [menuCollapsedVisualHeight, setMenuCollapsedVisualHeight] = useState(metrics.menuHeight);
  const [menuExtraHeight, setMenuExtraHeight] = useState(0);
  const [menuHidden, setMenuHidden] = useState(false);
  const overlaySeqRef = useRef(0);
  const warnedOwnerIdsRef = useRef<Set<string>>(new Set());
  const [headerOverlayRegistry, setHeaderOverlayRegistry] = useState<Record<string, { content: ReactNode | null; priority: number; seq: number; tabKey: string | null }>>({});

  const setHeaderOverlayContent = useCallback((content: ReactNode | null, ownerId: string, priorityOrOptions: number | { priority?: number; tabKey?: string | null } = 10) => {
    if (!ownerId) return;
    const priority = typeof priorityOrOptions === 'number' ? priorityOrOptions : (priorityOrOptions.priority ?? 10);
    const tabKey = typeof priorityOrOptions === 'number' ? null : (priorityOrOptions.tabKey ?? null);
    if (__DEV__ && !ownerId.startsWith('hdr:') && !warnedOwnerIdsRef.current.has(ownerId)) {
      warnedOwnerIdsRef.current.add(ownerId);
      console.warn(
        `[TabLayer] Header overlay ownerId "${ownerId}" is not namespaced. Use useHeaderOverlay() for global consistency.`,
      );
    }
    setHeaderOverlayRegistry((prev) => {
      const next = { ...prev };
      if (content === null) {
        delete next[ownerId];
        return next;
      }
      const existing = prev[ownerId];
      if (
        existing &&
        existing.content === content &&
        existing.priority === priority &&
        existing.tabKey === tabKey
      ) {
        return prev;
      }
      overlaySeqRef.current += 1;
      next[ownerId] = {
        content,
        priority,
        seq: overlaySeqRef.current,
        tabKey,
      };
      return next;
    });
  }, []);

  const clearHeaderOverlayContent = useCallback((ownerId: string) => {
    if (!ownerId) return;
    if (__DEV__ && !ownerId.startsWith('hdr:') && !warnedOwnerIdsRef.current.has(ownerId)) {
      warnedOwnerIdsRef.current.add(ownerId);
      console.warn(
        `[TabLayer] Header clear ownerId "${ownerId}" is not namespaced. Use useHeaderOverlay() for global consistency.`,
      );
    }
    setHeaderOverlayRegistry((prev) => {
      if (!prev[ownerId]) return prev;
      const next = { ...prev };
      delete next[ownerId];
      return next;
    });
  }, []);

  const headerOverlayContent = useMemo(() => {
    const entries = Object.values(headerOverlayRegistry);
    if (!entries.length) return null;
    const sorted = [...entries].sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      return b.seq - a.seq;
    });
    return sorted[0]?.content ?? null;
  }, [headerOverlayRegistry]);

  // Tab-scoped selector: AppTabHeader uses this so it never paints the
  // previous tab's overlay during a navigation transition. Entries with
  // tabKey === null are global (tab-agnostic) and always eligible.
  const getHeaderOverlayForTab = useCallback((activeTabKey: string): ReactNode | null => {
    const entries = Object.values(headerOverlayRegistry).filter(
      (e) => e.tabKey === null || e.tabKey === activeTabKey,
    );
    if (!entries.length) return null;
    const sorted = [...entries].sort((a, b) => {
      if (a.priority !== b.priority) return b.priority - a.priority;
      return b.seq - a.seq;
    });
    return sorted[0]?.content ?? null;
  }, [headerOverlayRegistry]);

  const hasHeaderOverlayForTab = useCallback((activeTabKey: string): boolean => {
    return Object.values(headerOverlayRegistry).some(
      (e) => (e.tabKey === null || e.tabKey === activeTabKey) && e.content != null,
    );
  }, [headerOverlayRegistry]);

  // Reset animated and state values when screen dimensions change (rotation, etc.).
  // menuProgressValue / menuVisualHeightValue are stable refs — in deps for exhaustive-deps compliance only.
  useEffect(() => {
    setMenuVisualHeight(metrics.menuHeight);
    setMenuExpandProgress(0);
    setMenuCollapsedVisualHeight(metrics.menuHeight);
    setMenuExtraHeight(0);
    menuProgressValue.setValue(0);
    menuVisualHeightValue.setValue(metrics.menuHeight);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [metrics.menuHeight]);

  const value = useMemo<TabLayerMetrics>(
    () => ({
      ...metrics,
      menuVisualHeight,
      menuExpandProgress,
      menuCollapsedVisualHeight,
      menuExtraHeight,
      headerOverlayContent,
      getHeaderOverlayForTab,
      hasHeaderOverlayForTab,
      setHeaderOverlayContent,
      clearHeaderOverlayContent,
      menuProgressValue,
      menuVisualHeightValue,
      setMenuVisualHeight,
      setMenuExpandProgress,
      setMenuCollapsedVisualHeight,
      setMenuExtraHeight,
      menuHidden,
      setMenuHidden,
    }),
    // menuProgressValue / menuVisualHeightValue are stable refs;
    // setters from useState are also stable — safe to omit from deps.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [clearHeaderOverlayContent, getHeaderOverlayForTab, hasHeaderOverlayForTab, headerOverlayContent, metrics, menuCollapsedVisualHeight, menuExpandProgress, menuExtraHeight, menuHidden, menuVisualHeight, setHeaderOverlayContent]
  );

  return <TabLayerContext.Provider value={value}>{children}</TabLayerContext.Provider>;
}

export function useTabLayer() {
  const context = useContext(TabLayerContext);
  if (!context) {
    throw new Error('useTabLayer must be used inside TabLayerProvider');
  }
  return context;
}
