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

// MOBILE_INDUSTRIAL_CONSUMPTION_GUIDE: notifications polling allowlist = 300s
// Plan Maestro 2026 §3.4: minimizamos horas-CPU en Render free. Idle poll
// pasa de 120s a 300s. AppState/active sigue refrescando, pero con un
// anti-stampede de 30s para no relanzar un fetch reciente al alternar tabs.
const POLL_INTERVAL_MS = 300000;
const MIN_REFRESH_INTERVAL_MS = 30000;

export function NotificationsProvider({ children }: { children: ReactNode }) {
  const { actorId } = useAuth();
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const inFlightRef = useRef(false);
  const lastFetchAtRef = useRef(0);

  const refreshUnreadCount = useCallback(async () => {
    if (!actorId) {
      setUnreadCount(0);
      return;
    }
    if (inFlightRef.current) return;
    // Anti-stampede: si tenemos un valor reciente, no relanzamos el fetch.
    // Cualquier consumidor que necesite el contador lee del context.
    if (Date.now() - lastFetchAtRef.current < MIN_REFRESH_INTERVAL_MS) return;

    inFlightRef.current = true;
    setLoading(true);
    try {
      const response = await notificationsApi.getUnreadCount();
      setUnreadCount(Number(response?.unread || 0));
      lastFetchAtRef.current = Date.now();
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
