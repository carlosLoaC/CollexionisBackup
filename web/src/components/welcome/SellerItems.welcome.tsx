import { Welcome } from '@/components/welcome/Welcome';

export default function SellerItemsWelcome() {
  return (
    <Welcome
      title="SellerItems"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
