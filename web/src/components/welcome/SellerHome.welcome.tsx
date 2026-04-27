import { Welcome } from '@/components/welcome/Welcome';

export default function SellerHomeWelcome() {
  return (
    <Welcome
      title="SellerHome"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
