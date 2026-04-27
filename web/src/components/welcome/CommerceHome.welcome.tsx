import { Welcome } from '@/components/welcome/Welcome';

export default function CommerceHomeWelcome() {
  return (
    <Welcome
      title="CommerceHome"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
