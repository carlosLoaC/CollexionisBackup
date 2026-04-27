import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemMetricsWelcome() {
  return (
    <ComingSoonPanel
      title="Metrics"
      description="Métricas del sistema: uso, salud y performance."
      icon="📊"
      bullets={['KPIs', 'Tendencias', 'Alertas']}
    />
  );
}
