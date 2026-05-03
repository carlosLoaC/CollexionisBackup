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

  useFocusEffect(
    useCallback(() => {
      if (!enabled) {
        return () => {};
      }
      setHeaderOverlayContent(content, normalizedOwnerId, priority);
      return () => {
        clearHeaderOverlayContent(normalizedOwnerId);
      };
    }, [clearHeaderOverlayContent, content, enabled, normalizedOwnerId, priority, setHeaderOverlayContent]),
  );
}
