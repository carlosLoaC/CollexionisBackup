import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyItemsWelcome() {
  return (
    <ComingSoonPanel
      title="Items"
      description="Gestión de items y catálogo global de la empresa."
      icon="📦"
      bullets={['Catálogo', 'Variantes', 'Publicación y validación']}
    />
  );
}
