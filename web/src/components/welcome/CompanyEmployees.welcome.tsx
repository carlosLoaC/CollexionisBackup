import { Welcome } from '@/components/welcome/Welcome';

export default function CompanyEmployeesWelcome() {
  return (
    <Welcome
      title="CompanyEmployees"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
