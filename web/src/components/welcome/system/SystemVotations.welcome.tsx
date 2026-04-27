import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemVotationsWelcome() {
  return (
    <ComingSoonPanel
      title="Votations"
      description="Gestión de votaciones: configuración, moderación y resultados."
      icon="🗳️"
      bullets={['Votaciones activas', 'Moderación', 'Resultados']}
    />
  );
}
