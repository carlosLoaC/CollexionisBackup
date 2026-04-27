import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemAchievementsWelcome() {
  return (
    <ComingSoonPanel
      title="Achievements"
      description="Logros y progresión: reglas, niveles y calibración."
      icon="🏆"
      bullets={['Definición', 'Reglas', 'Calibración y control']}
    />
  );
}
