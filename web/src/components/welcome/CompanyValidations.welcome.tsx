import { Welcome } from '@/components/welcome/Welcome';

export default function CompanyValidationsWelcome() {
  return (
    <Welcome
      title="CompanyValidations"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
