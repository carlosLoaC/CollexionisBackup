import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerMyCollectionsWelcome() {
  return (
    <ComingSoonPanel
      title="Mis colecciones"
      description="Colecciones que vendes o gestionas para tu operación de comercio."
      icon="🗂️"
      bullets={['Resumen por colección', 'Acciones rápidas', 'Recomendaciones de mercado']}
    />
  );
}
