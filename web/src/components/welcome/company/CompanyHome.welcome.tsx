import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyHomeWelcome() {
  return (
    <ComingSoonPanel
      title="Inicio"
      description="Panel de empresa: control, operación y publicaciones a escala."
      icon="🏢"
      bullets={['Resumen ejecutivo', 'Alertas clave', 'Accesos rápidos']}
    />
  );
}
