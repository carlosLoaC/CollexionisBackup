import { Welcome } from '@/components/welcome/Welcome';

export default function CompanyMyShowcaseWelcome() {
  return (
    <Welcome
      title="CompanyMyShowcase"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
