import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceTradesWelcome() {
  return (
    <ComingSoonPanel
      title="Trades"
      description="Intercambios y acuerdos: negociación, estado y seguimiento."
      icon="🔁"
      bullets={['Intercambios activos', 'Propuestas y contraofertas', 'Historial y estado']}
    />
  );
}
