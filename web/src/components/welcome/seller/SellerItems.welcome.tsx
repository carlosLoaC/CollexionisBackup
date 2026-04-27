import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerItemsWelcome() {
  return (
    <ComingSoonPanel
      title="Items"
      description="Gestiona tus items en venta: catálogo, precios y estado."
      icon="📦"
      bullets={['Publicar y despublicar', 'Editar precio y condiciones', 'Inventario y stock']}
    />
  );
}
