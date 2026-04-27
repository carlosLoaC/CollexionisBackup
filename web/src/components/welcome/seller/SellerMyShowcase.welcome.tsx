import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerMyShowcaseWelcome() {
  return (
    <ComingSoonPanel
      title="Mi vitrina"
      description="Tu vitrina: todo lo que estás ofreciendo al mercado."
      icon="🖼️"
      bullets={['Venta, intercambio y subasta', 'Optimización de publicaciones', 'Oportunidades y matches']}
    />
  );
}
