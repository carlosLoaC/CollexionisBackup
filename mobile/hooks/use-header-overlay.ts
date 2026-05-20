import { useTabLayer } from '@/contexts/TabLayerContext';
import { useFocusEffect, usePathname } from 'expo-router';
import { ReactNode, useCallback, useEffect, useRef, useState } from 'react';

type Options = {
  ownerId: string;
  content: ReactNode | null;
  priority?: number;
  enabled?: boolean;
  /**
   * Tab key this overlay belongs to. If omitted, it is captured from the
   * pathname the FIRST time this hook is focused, and never reassigned —
   * because `usePathname()` is global to the navigator. If we re-derived it
   * on every pathname change, every mounted-but-blurred tab would overwrite
   * its tabKey with the currently active tab's key and stomp on the new
   * tab's overlay. Pass `null` to mark the overlay as tab-agnostic.
   */
  tabKey?: string | null;
};

function resolveTabKeyFromPathname(pathname: string): string {
  const parts = pathname.split('/').filter(Boolean);
  return parts[parts.length - 1] || 'Home';
}

export function useHeaderOverlay({ ownerId, content, priority = 10, enabled = true, tabKey }: Options) {
  const { setHeaderOverlayContent, clearHeaderOverlayContent } = useTabLayer();
  const pathname = usePathname();
  const normalizedOwnerId = ownerId.startsWith('hdr:') ? ownerId : `hdr:${ownerId}`;

  // Capture tabKey ONCE per owner. If the caller passed an explicit tabKey
  // (string or null), respect it. Otherwise, lock it to the pathname active
  // at the moment of first focus and freeze it afterward.
  const capturedTabKeyRef = useRef<string | null | undefined>(undefined);
  const [resolvedTabKey, setResolvedTabKey] = useState<string | null>(() => {
    if (tabKey === null) return null;
    if (typeof tabKey === 'string' && tabKey.length > 0) return tabKey;
    return resolveTabKeyFromPathname(pathname);
  });

  // If caller passes an explicit tabKey, honor changes to it.
  useEffect(() => {
    if (tabKey === undefined) return;
    capturedTabKeyRef.current = tabKey;
    setResolvedTabKey(tabKey);
  }, [tabKey]);

  // First focus pass: lock tabKey to the pathname active when this owner is
  // actually visible. After this, pathname changes are ignored — preventing
  // mounted-but-blurred tabs from re-registering with the active tab's key.
  useFocusEffect(
    useCallback(() => {
      if (tabKey !== undefined) return;
      if (capturedTabKeyRef.current !== undefined) return;
      const captured = resolveTabKeyFromPathname(pathname);
      capturedTabKeyRef.current = captured;
      setResolvedTabKey(captured);
    }, [pathname, tabKey]),
  );

  // Global rule: never mount the header overlay until the caller knows what
  // to render. If content is null/undefined, we skip the registration entirely
  // (instead of mounting a placeholder, which would cause visible flickers as
  // the screen rehydrates). Callers should pass `null` while their data is
  // still settling, and only return real content once the final shape is
  // decided.
  const isReady = enabled && content !== null && content !== undefined;

  // Lifecycle registration: register on mount, keep registered until unmount.
  // Critical for tab navigation — clearing on blur creates a transparent gap
  // during the navigation transition while the incoming tab is not yet focused.
  // The registry's tab-scoped selector (in AppTabHeader) routes the overlay
  // belonging to the active tab to the visible slot, so old tabs never paint.
  useEffect(() => {
    if (!isReady) return;
    setHeaderOverlayContent(content, normalizedOwnerId, { priority, tabKey: resolvedTabKey });
    return () => {
      clearHeaderOverlayContent(normalizedOwnerId);
    };
  }, [clearHeaderOverlayContent, content, isReady, normalizedOwnerId, priority, resolvedTabKey, setHeaderOverlayContent]);

  // Focus bump: re-set the same content so its seq advances above other
  // mounted-but-blurred tabs. No cleanup on blur — the entry survives until
  // unmount so neighbour tabs never see a transparent header gap.
  useFocusEffect(
    useCallback(() => {
      if (!isReady) return;
      setHeaderOverlayContent(content, normalizedOwnerId, { priority, tabKey: resolvedTabKey });
    }, [content, isReady, normalizedOwnerId, priority, resolvedTabKey, setHeaderOverlayContent]),
  );
}
