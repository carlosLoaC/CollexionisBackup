import { Welcome } from '@/components/welcome/Welcome';

export default function CompanyMyCollectionsWelcome() {
  return (
    <Welcome
      title="CompanyMyCollections"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
