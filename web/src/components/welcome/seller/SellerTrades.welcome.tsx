import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerTradesWelcome() {
  return (
    <ComingSoonPanel
      title="Intercambios"
      description="Negociación y seguimiento de intercambios entre coleccionistas."
      icon="🔁"
      bullets={['Intercambios activos', 'Propuestas y contraofertas', 'Historial y estado']}
    />
  );
}
