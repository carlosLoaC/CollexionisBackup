import { Welcome } from '@/components/welcome/Welcome';

type SystemWelcomeRouterProps = {
  pathname?: string;
};

export default function SystemWelcomeRouter({ pathname }: SystemWelcomeRouterProps) {
  return (
    <Welcome
      eyebrow="System"
      title="Bienvenido al panel de sistema"
      description="El modo de bienvenida está activo para rutas de administración."
      bulletsTitle="Siguiente"
      bullets={[
        'Audita estado y cumplimiento',
        'Revisa métricas operativas',
        pathname ? `Ruta actual: ${pathname}` : 'Ruta actual disponible',
      ]}
    />
  );
}
