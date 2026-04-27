import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyDashboardWelcome() {
  return (
    <ComingSoonPanel
      title="Dashboard"
      description="Métricas de operación, releases y rendimiento global."
      icon="📊"
      bullets={['KPIs principales', 'Actividad reciente', 'Pendientes y alertas']}
    />
  );
}
