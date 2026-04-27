import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function NotificationsWelcome() {
  return (
    <ComingSoonPanel
      title="Notificaciones"
      description="Centro de notificaciones del panel (actividad, transacciones, alertas y sistema)."
      icon="🔔"
      bullets={['Bandeja de actividad', 'Alertas del sistema', 'Preferencias por tipo']}
    />
  );
}
