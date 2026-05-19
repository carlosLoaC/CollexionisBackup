import { useTabLayer } from '@/contexts/TabLayerContext';
import { useFocusEffect } from 'expo-router';
import { ReactNode, useCallback } from 'react';

type Options = {
  ownerId: string;
  content: ReactNode | null;
  priority?: number;
  enabled?: boolean;
};

export function useHeaderOverlay({ ownerId, content, priority = 10, enabled = true }: Options) {
  const { setHeaderOverlayContent, clearHeaderOverlayContent } = useTabLayer();
  const normalizedOwnerId = ownerId.startsWith('hdr:') ? ownerId : `hdr:${ownerId}`;

  // Global rule: never mount the header overlay until the caller knows what
  // to render. If content is null/undefined, we skip the registration entirely
  // (instead of mounting a placeholder, which would cause visible flickers as
  // the screen rehydrates). Callers should pass `null` while their data is
  // still settling, and only return real content once the final shape is
  // decided.
  const isReady = enabled && content !== null && content !== undefined;

  useFocusEffect(
    useCallback(() => {
      if (!isReady) {
        return () => {};
      }
      setHeaderOverlayContent(content, normalizedOwnerId, priority);
      return () => {
        clearHeaderOverlayContent(normalizedOwnerId);
      };
    }, [clearHeaderOverlayContent, content, isReady, normalizedOwnerId, priority, setHeaderOverlayContent]),
  );
}
