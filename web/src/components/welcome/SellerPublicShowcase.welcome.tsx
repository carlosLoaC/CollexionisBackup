import { Welcome } from '@/components/welcome/Welcome';

export default function SellerPublicShowcaseWelcome() {
  return (
    <Welcome
      title="SellerPublicShowcase"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
