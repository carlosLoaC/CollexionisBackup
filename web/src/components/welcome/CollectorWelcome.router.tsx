import { Welcome } from '@/components/welcome/Welcome';

type CollectorWelcomeRouterProps = {
  pathname?: string;
};

export default function CollectorWelcomeRouter({ pathname }: CollectorWelcomeRouterProps) {
  return (
    <Welcome
      eyebrow="Collector"
      title="Bienvenido al panel de coleccionista"
      description="Estamos terminando la experiencia guiada. Mientras tanto puedes seguir navegando normalmente."
      bulletsTitle="Siguiente"
      bullets={[
        'Revisa tus colecciones e items',
        'Gestiona tu vitrina y ofertas',
        pathname ? `Ruta actual: ${pathname}` : 'Ruta actual disponible',
      ]}
    />
  );
}
