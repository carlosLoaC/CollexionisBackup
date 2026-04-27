import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemHomeWelcome() {
  return (
    <ComingSoonPanel
      title="Inicio"
      description="Administración del sistema: control, auditoría y estado operativo."
      icon="🛡️"
      bullets={['Visión general', 'Alertas y pendientes', 'Accesos rápidos']}
    />
  );
}
