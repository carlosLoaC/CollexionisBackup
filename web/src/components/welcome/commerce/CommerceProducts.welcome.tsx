import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceProductsWelcome() {
  return (
    <ComingSoonPanel
      title="Products"
      description="Gestión de productos, precios y disponibilidad."
      icon="🧩"
      bullets={['Catálogo', 'Precios', 'Disponibilidad y publicación']}
    />
  );
}
