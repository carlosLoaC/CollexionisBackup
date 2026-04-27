import { Welcome } from '@/components/welcome/Welcome';

export default function CommonNotificationsWelcome() {
  return (
    <Welcome
      title="CommonNotifications"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
