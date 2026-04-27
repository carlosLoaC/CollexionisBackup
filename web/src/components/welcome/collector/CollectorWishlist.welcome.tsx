import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorWishlistWelcome() {
  return (
    <ComingSoonPanel
      title="Lista de deseos"
      description="Agrega ítems o colecciones desde el buscador para verlos aquí."
      icon="⭐"
      bullets={['Colecciones deseadas', 'Ítems deseados', 'Recordatorios y oportunidades']}
    />
  );
}
