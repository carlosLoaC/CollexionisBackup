import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceMyCollectionsWelcome() {
  return (
    <ComingSoonPanel
      title="My Collections"
      description="Colecciones que maneja el comercio para organizar inventario y catálogo."
      icon="🗂️"
      bullets={['Resumen por colección', 'Acciones rápidas', 'Recomendaciones']}
    />
  );
}
