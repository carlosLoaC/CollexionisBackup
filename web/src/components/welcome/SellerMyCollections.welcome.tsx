import { Welcome } from '@/components/welcome/Welcome';

export default function SellerMyCollectionsWelcome() {
  return (
    <Welcome
      title="SellerMyCollections"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
