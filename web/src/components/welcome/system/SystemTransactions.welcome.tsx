import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemTransactionsWelcome() {
  return (
    <ComingSoonPanel
      title="Transactions"
      description="Visibilidad y control de transacciones: estado, fraude y auditoría."
      icon="🧾"
      bullets={['Listado', 'Estados', 'Alertas y revisión']}
    />
  );
}
