import { Welcome } from '@/components/welcome/Welcome';

export default function CommerceDashboardWelcome() {
  return (
    <Welcome
      title="CommerceDashboard"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
