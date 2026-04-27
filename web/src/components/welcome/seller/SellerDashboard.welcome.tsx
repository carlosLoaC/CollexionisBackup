import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerDashboardWelcome() {
  return (
    <ComingSoonPanel
      title="Dashboard"
      description="Indicadores, métricas y accesos rápidos para vender mejor."
      icon="📊"
      bullets={['Métricas de ventas', 'Tendencias por colección', 'Atajos de publicación']}
    />
  );
}
