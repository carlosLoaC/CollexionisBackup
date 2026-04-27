import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerOffersWelcome() {
  return (
    <ComingSoonPanel
      title="Ofertas"
      description="Administra ofertas entrantes y salientes con control total."
      icon="📬"
      bullets={['Recibidas y enviadas', 'Aceptar / rechazar', 'Historial de negociación']}
    />
  );
}
