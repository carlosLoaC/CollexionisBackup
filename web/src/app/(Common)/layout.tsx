import { PanelShell } from '@/components/shell/PanelShell';

export default function CommonLayout({ children }: { children: React.ReactNode }) {
  return <PanelShell>{children}</PanelShell>;
}
