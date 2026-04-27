import { Welcome } from '@/components/welcome/Welcome';

export default function CompanyHomeWelcome() {
  return (
    <Welcome
      title="CompanyHome"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
