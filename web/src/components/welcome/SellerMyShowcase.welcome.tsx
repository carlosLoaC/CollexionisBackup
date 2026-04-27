import { Welcome } from '@/components/welcome/Welcome';

export default function SellerMyShowcaseWelcome() {
  return (
    <Welcome
      title="SellerMyShowcase"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
