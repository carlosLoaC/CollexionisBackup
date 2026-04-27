import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyMyCollectionsWelcome() {
  return (
    <ComingSoonPanel
      title="My Collections"
      description="Colecciones que administra la empresa para organizar catálogo y releases."
      icon="🗂️"
      bullets={['Resumen por colección', 'Acciones rápidas', 'Recomendaciones']}
    />
  );
}
