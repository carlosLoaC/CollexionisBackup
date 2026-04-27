'use client';

import type { ReactNode } from 'react';

import { PanelShell } from '@/components/shell/PanelShell';

export default function CommerceLayout({
  children,
}: {
  children: ReactNode;
}) {
  return (
    <PanelShell requiredRole="COMMERCE">{children}</PanelShell>
  );
}
