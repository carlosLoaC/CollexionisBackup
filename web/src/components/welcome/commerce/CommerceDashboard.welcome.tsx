import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceDashboardWelcome() {
  return (
    <ComingSoonPanel
      title="Dashboard"
      description="Indicadores de operación y accesos rápidos al núcleo de tu comercio."
      icon="📊"
      bullets={['Ventas y actividad', 'Pedidos y entregas', 'Alertas y pendientes']}
    />
  );
}
