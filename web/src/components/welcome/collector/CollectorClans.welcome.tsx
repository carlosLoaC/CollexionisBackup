import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorClansWelcome() {
  return (
    <ComingSoonPanel
      title="Clanes"
      description="Explora y gestiona clanes de coleccionistas."
      icon="🛡️"
      bullets={['Listado de clanes', 'Acciones rápidas', 'Recomendaciones y oportunidades']}
    />
  );
}
