import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceOrdersWelcome() {
  return (
    <ComingSoonPanel
      title="Orders"
      description="Pedidos, estados, envíos y conciliación."
      icon="🧾"
      bullets={['Lista de pedidos', 'Estados y seguimiento', 'Entregas y devoluciones']}
    />
  );
}
