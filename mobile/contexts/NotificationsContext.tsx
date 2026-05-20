import { subscribeNotificationsRefresh } from '@/utils/notifications-refresh-events';
import { notificationsApi } from '@collexionis/lib';
import { useAuth } from '@/contexts/AuthContext';
import React, { createContext, ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';

type NotificationsContextValue = {
  unreadCount: number;
  loading: boolean;
  refreshUnreadCount: () => Promise<void>;
};

const NotificationsContext = createContext<NotificationsContextValue | undefined>(undefined);

// MOBILE_INDUSTRIAL_CONSUMPTION_GUIDE: notifications polling allowlist = 120s
const POLL_INTERVAL_MS = 120000;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { actorId } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);

  const refreshUnreadCount = useCallback(async () => {
    if (!actorId) {
      setUnreadCount(0);
      return;
    }
    if (inFlightRef.current) return;

    inFlightRef.current = true;
    setLoading(true);
    try {
      const response = await notificationsApi.getUnreadCount();
      setUnreadCount(Number(response?.unread || 0));
    } catch {
      // Keep last known count on transient failures.
    } finally {
      inFlightRef.current = false;
      setLoading(false);
    }
  }, [actorId]);

  useEffect(() => {
    if (!actorId) {
      setUnreadCount(0);
      return;
    }
    void refreshUnreadCount();
  }, [actorId, refreshUnreadCount]);

  useEffect(() => {
    const unsubscribe = subscribeNotificationsRefresh(() => {
      void refreshUnreadCount();
    });

    const appStateSubscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        void refreshUnreadCount();
      }
    });

    const intervalId = setInterval(() => {
      if (AppState.currentState === 'active') {
        void refreshUnreadCount();
      }
    }, POLL_INTERVAL_MS);

    return () => {
      unsubscribe();
      appStateSubscription.remove();
      clearInterval(intervalId);
    };
  }, [refreshUnreadCount]);

  const value = useMemo(
    () => ({ unreadCount, loading, refreshUnreadCount }),
    [unreadCount, loading, refreshUnreadCount],
  );

  return <NotificationsContext.Provider value={value}>{children}</NotificationsContext.Provider>;
}

export function useNotifications() {
  const context = useContext(NotificationsContext);
  if (!context) {
    throw new Error('useNotifications must be used within a NotificationsProvider');
  }
  return context;
}
