import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  onlineManager,
  QueryClient,
} from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createAsyncStoragePersister } from '@tanstack/query-async-storage-persister';
import { ReactNode, useEffect, useState } from 'react';

const ONE_MINUTE = 60_000;

function createMobileQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        retry: 2,
        // Industrial cache-first policy (no-anti-sleep policy, 2026-05-19).
        // Render free-tier hours are precious; we must serve from cache as
        // hard as possible. 15 min stale window means a tab switch within
        // 15 min never touches backend. 24 h gcTime keeps the warm cache
        // resident across app suspensions.
        staleTime: 15 * ONE_MINUTE,
        gcTime: 24 * 60 * ONE_MINUTE,
        // Never refetch on mount/focus. The mutation-outbox + manual pull-
        // to-refresh + targeted invalidateQueries on writes own freshness.
        refetchOnMount: false,
        refetchOnReconnect: 'always',
        refetchOnWindowFocus: false,
        // networkMode 'offlineFirst' keeps queries served from cache when
        // offline and only re-runs on reconnect — never burns retries on
        // a known-down network.
        networkMode: 'offlineFirst',
      },
      mutations: {
        retry: 1,
        networkMode: 'offlineFirst',
      },
    },
  });
}

export function ReactQueryProvider({ children }: { children: ReactNode }) {
  const [queryClient] = useState(createMobileQueryClient);
  const [persister] = useState(() =>
    createAsyncStoragePersister({
      storage: AsyncStorage,
      key: 'collexionis-rq-cache',
    })
  );

  useEffect(() => {
    // Do not require NetInfo at runtime because stale local dev clients can crash
    // before the fallback path executes. Keep queries online by default.
    onlineManager.setOnline(true);
    return () => undefined;
  }, []);

  return (
    <PersistQueryClientProvider
      client={queryClient}
      persistOptions={{
        persister,
        maxAge: 7 * 24 * 60 * 60 * 1000,
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
