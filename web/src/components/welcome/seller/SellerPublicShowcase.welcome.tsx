import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerPublicShowcaseWelcome() {
  return (
    <ComingSoonPanel
      title="Vitrina pública"
      description="Explora el marketplace público y detecta oportunidades."
      icon="🌐"
      bullets={['Listado público', 'Búsqueda avanzada', 'Notificaciones y alertas']}
    />
  );
}
