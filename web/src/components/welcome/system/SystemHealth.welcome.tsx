import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemHealthWelcome() {
  return (
    <ComingSoonPanel
      title="Health"
      description="Estado de servicios, integraciones y conectividad."
      icon="🩺"
      bullets={['Servicios', 'Integraciones', 'Incidentes']}
    />
  );
}
