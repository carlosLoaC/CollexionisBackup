import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SettingsWelcome() {
  return (
    <ComingSoonPanel
      title="Ajustes"
      description="Las configuraciones globales del panel se gestionarán aquí."
      icon="⚙️"
      bullets={['Apariencia', 'Notificaciones', 'Privacidad']}
    />
  );
}
