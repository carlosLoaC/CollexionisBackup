import { Welcome } from '@/components/welcome/Welcome';

export default function CompanyItemsWelcome() {
  return (
    <Welcome
      title="CompanyItems"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
