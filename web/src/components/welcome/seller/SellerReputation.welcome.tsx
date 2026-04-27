import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerReputationWelcome() {
  return (
    <ComingSoonPanel
      title="Reputación"
      description="Tu reputación y señales de confianza para vender con más conversión."
      icon="⭐"
      bullets={['Historial de transacciones', 'Calificaciones y comentarios', 'Indicadores de confianza']}
    />
  );
}
