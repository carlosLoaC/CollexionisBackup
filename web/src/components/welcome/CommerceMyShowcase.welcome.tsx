import { Welcome } from '@/components/welcome/Welcome';

export default function CommerceMyShowcaseWelcome() {
  return (
    <Welcome
      title="CommerceMyShowcase"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
