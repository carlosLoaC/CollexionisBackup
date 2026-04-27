import { Welcome } from '@/components/welcome/Welcome';

export default function CommerceItemsWelcome() {
  return (
    <Welcome
      title="CommerceItems"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
