import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceHomeWelcome() {
  return (
    <ComingSoonPanel
      title="Inicio"
      description="Tu operación comercial: ventas, pedidos, clientes y rendimiento."
      icon="🛒"
      bullets={['Resumen de actividad', 'Alertas clave', 'Accesos rápidos']}
    />
  );
}
