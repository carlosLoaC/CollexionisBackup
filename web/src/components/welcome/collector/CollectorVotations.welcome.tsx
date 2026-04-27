import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorVotationsWelcome() {
  return (
    <ComingSoonPanel
      title="Votaciones"
      description="Participa, decide y consulta resultados de la comunidad."
      icon="🗳️"
      bullets={['Votaciones activas', 'Resultados recientes', 'Recomendaciones y oportunidades']}
    />
  );
}
