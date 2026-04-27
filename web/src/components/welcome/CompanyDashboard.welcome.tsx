import { Welcome } from '@/components/welcome/Welcome';

export default function CompanyDashboardWelcome() {
  return (
    <Welcome
      title="CompanyDashboard"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
