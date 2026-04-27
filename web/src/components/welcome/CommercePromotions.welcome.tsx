import { Welcome } from '@/components/welcome/Welcome';

export default function CommercePromotionsWelcome() {
  return (
    <Welcome
      title="CommercePromotions"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
