'use client';

import type { ReactNode } from 'react';

import { PanelShell } from '@/components/shell/PanelShell';

export default function CompanyLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <PanelShell requiredRole="COMPANY">{children}</PanelShell>
  );
}
