import { Welcome } from '@/components/welcome/Welcome';

export default function CommerceCustomersWelcome() {
  return (
    <Welcome
      title="CommerceCustomers"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
