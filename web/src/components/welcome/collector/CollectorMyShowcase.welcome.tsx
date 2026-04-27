import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorMyShowcaseWelcome() {
  return (
    <ComingSoonPanel
      title="Mi vitrina"
      description="Aún no tienes ítems o colecciones en venta, intercambio o puja."
      icon="🖼️"
      bullets={['Publicar en venta', 'Marcar para intercambio', 'Iniciar pujas']}
    />
  );
}
