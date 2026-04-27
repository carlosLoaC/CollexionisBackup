import { Welcome } from '@/components/welcome/Welcome';

export default function SellerDashboardWelcome() {
  return (
    <Welcome
      title="SellerDashboard"
      description="Esta sección está en preparación."
      bulletsTitle="Próximamente"
      bullets={[
        'Contenido en construcción',
        'Experiencia guiada próximamente',
      ]}
    />
  );
}
