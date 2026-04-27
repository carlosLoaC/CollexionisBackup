'use client';

import type { ReactNode } from 'react';


import { ErrorBoundary } from '@/components/ui/ErrorBoundary';
import { ReactQueryProvider } from '@/contexts/ReactQueryProvider';
import { PanelShell } from '@/components/shell/PanelShell';
import CollectorWelcomeRouter from '@/components/welcome/CollectorWelcome.router';
import { usePathname, useSearchParams } from 'next/navigation';

export default function CollectorLayout({ children }: { children: ReactNode }) {
	const pathname = usePathname();
	const searchParams = useSearchParams();
  const isProd = process.env.NODE_ENV === 'production';
  const welcomeFlagEnabled = process.env.NEXT_PUBLIC_ENABLE_WELCOME_MODE === 'true';
  const allowWelcomeMode = !isProd || welcomeFlagEnabled;
  const forceWelcome = allowWelcomeMode && searchParams.get('welcome') === '1';

  return (
    <ReactQueryProvider>
      <ErrorBoundary>
        <PanelShell requiredRole="COLLECTOR">
				{forceWelcome ? <CollectorWelcomeRouter pathname={pathname} /> : children}
			</PanelShell>
      </ErrorBoundary>
    </ReactQueryProvider>
  );
}
