import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommercePromotionsWelcome() {
  return (
    <ComingSoonPanel
      title="Promotions"
      description="Promociones y campañas: descuentos, cupones y reglas."
      icon="🏷️"
      bullets={['Campañas', 'Cupones', 'Reglas y vigencias']}
    />
  );
}
