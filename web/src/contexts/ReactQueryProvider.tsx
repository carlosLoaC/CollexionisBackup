import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ReactNode, useState } from 'react';
import { isRetryable } from '@collexionis/lib/utils';

export function ReactQueryProvider({ children }: { children: ReactNode }) {
  const [client] = useState(() => new QueryClient({
    defaultOptions: {
      queries: {
        retry: (failureCount, error) => {
          if (failureCount >= 2) return false;
          return isRetryable(error);
        },
        // Industrial cache-first policy (no-anti-sleep policy, 2026-05-19).
        // 15 min stale + 60 min gc means in-session navigation reuses
        // cached data instead of waking sleeping backend services.
        staleTime: 1000 * 60 * 15,
        refetchOnMount: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: 'always',
        gcTime: 1000 * 60 * 60,
      },
      mutations: {
        retry: (failureCount, error) => {
          if (failureCount >= 1) return false;
          return isRetryable(error);
        },
      },
    },
  }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
