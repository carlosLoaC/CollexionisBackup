import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SellerTransactionsWelcome() {
  return (
    <ComingSoonPanel
      title="Transacciones"
      description="Historial, pagos y seguimiento de operaciones."
      icon="🧾"
      bullets={['Estado por operación', 'Comprobantes y conciliación', 'Alertas y pendientes']}
    />
  );
}
