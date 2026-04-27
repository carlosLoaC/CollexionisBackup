import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceProfileWelcome() {
  return (
    <ComingSoonPanel
      title="Commerce Profile"
      description="Configura datos públicos, branding y preferencias de tu comercio."
      icon="🏷️"
      bullets={['Datos de negocio', 'Branding', 'Preferencias de operación']}
    />
  );
}
