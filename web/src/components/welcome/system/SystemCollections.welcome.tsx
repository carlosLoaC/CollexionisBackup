import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemCollectionsWelcome() {
  return (
    <ComingSoonPanel
      title="Collections"
      description="Gestión de colecciones: creación, validación y mantenimiento."
      icon="📚"
      bullets={['Listado de colecciones', 'Validaciones', 'Calidad y consistencia']}
    />
  );
}
