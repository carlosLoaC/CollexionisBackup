import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceCustomersWelcome() {
  return (
    <ComingSoonPanel
      title="Customers"
      description="Gestión de clientes: historial, segmentación y soporte."
      icon="👥"
      bullets={['Listado de clientes', 'Historial de compras', 'Segmentación']}
    />
  );
}
