import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorTransactionsWelcome() {
  return (
    <ComingSoonPanel
      title="Transacciones"
      description="Historial y seguimiento de compras, ventas e intercambios."
      icon="🧾"
      bullets={['Estado por operación', 'Historial y filtros', 'Próximos pasos y recordatorios']}
    />
  );
}
