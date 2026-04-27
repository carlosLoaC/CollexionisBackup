import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyProfileWelcome() {
  return (
    <ComingSoonPanel
      title="Company Profile"
      description="Datos, branding y configuración pública de la empresa."
      icon="🏷️"
      bullets={['Datos de empresa', 'Branding', 'Preferencias']}
    />
  );
}
