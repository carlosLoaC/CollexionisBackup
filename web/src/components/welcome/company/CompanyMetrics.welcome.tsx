import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyMetricsWelcome() {
  return (
    <ComingSoonPanel
      title="Métricas"
      description="Analítica de catálogo, comunidad y rendimiento."
      icon="📈"
      bullets={['KPIs', 'Tendencias', 'Reportes']}
    />
  );
}
