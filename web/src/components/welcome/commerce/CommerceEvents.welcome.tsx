import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceEventsWelcome() {
  return (
    <ComingSoonPanel
      title="Events"
      description="Eventos del comercio: lanzamientos, ferias y campañas."
      icon="📅"
      bullets={['Calendario', 'Promoción', 'Resultados']}
    />
  );
}
