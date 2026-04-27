'use client';

import type { ReactNode } from 'react';

import { PanelShell } from '@/components/shell/PanelShell';
import SystemWelcomeRouter from '@/components/welcome/SystemWelcome.router';
import { usePathname, useSearchParams } from 'next/navigation';

export default function SystemLayout({
  children,
}: {
  children: ReactNode;
}) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const isProd = process.env.NODE_ENV === 'production';
  const welcomeFlagEnabled = process.env.NEXT_PUBLIC_ENABLE_WELCOME_MODE === 'true';
  const allowWelcomeMode = !isProd || welcomeFlagEnabled;
  const forceWelcome = allowWelcomeMode && searchParams.get('welcome') === '1';

  return (
    <PanelShell requiredRole="SYSTEM">
      {forceWelcome ? <SystemWelcomeRouter pathname={pathname} /> : children}
    </PanelShell>
  );
}
