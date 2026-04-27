import { Welcome } from '@/components/welcome/Welcome';

export default function SellerOffersWelcome() {
  return (
    <Welcome
      title="SellerOffers"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
