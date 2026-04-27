import { Welcome } from '@/components/welcome/Welcome';

export default function CommerceMyCollectionsWelcome() {
  return (
    <Welcome
      title="CommerceMyCollections"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
