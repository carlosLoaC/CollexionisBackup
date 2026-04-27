import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyCommunityInsightsWelcome() {
  return (
    <ComingSoonPanel
      title="Community Insights"
      description="Señales de comunidad: demanda, votaciones, feedback y oportunidades."
      icon="🧠"
      bullets={['Demanda y tendencia', 'Feedback', 'Oportunidades']}
    />
  );
}
