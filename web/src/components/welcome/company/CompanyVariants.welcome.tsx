import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyVariantsWelcome() {
  return (
    <ComingSoonPanel
      title="Variants"
      description="Gestión de variantes: ediciones, rarezas y atributos."
      icon="🧬"
      bullets={['Ediciones', 'Rarezas', 'Atributos']}
    />
  );
}
