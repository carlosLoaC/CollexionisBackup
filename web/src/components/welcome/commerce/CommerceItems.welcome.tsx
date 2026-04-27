import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceItemsWelcome() {
  return (
    <ComingSoonPanel
      title="Items"
      description="Administra los items del comercio: catálogo, stock y publicación."
      icon="📦"
      bullets={['Catálogo y variantes', 'Stock', 'Publicación y visibilidad']}
    />
  );
}
