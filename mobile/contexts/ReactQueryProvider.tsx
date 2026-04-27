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
        staleTime: ONE_MINUTE,
        gcTime: 10 * ONE_MINUTE,
        refetchOnReconnect: true,
        refetchOnWindowFocus: false,
      },
      mutations: {
        retry: 1,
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
        maxAge: 24 * 60 * 60 * 1000,
      }}
    >
      {children}
    </PersistQueryClientProvider>
  );
}
