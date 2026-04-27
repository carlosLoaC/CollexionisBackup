import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceAnalyticsWelcome() {
  return (
    <ComingSoonPanel
      title="Analytics"
      description="Análisis de ventas, tráfico y conversión."
      icon="📈"
      bullets={['KPIs principales', 'Tendencias', 'Reportes exportables']}
    />
  );
}
