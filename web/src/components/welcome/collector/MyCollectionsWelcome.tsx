'use client';

import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function MyCollectionsPage() {
  return (
    <ComingSoonPanel
      title="Mis colecciones"
      description="Aquí verás el resumen y gestión de tus colecciones personales."
      icon="🗂️"
      bullets={['Resumen de tus colecciones', 'Acciones rápidas', 'Oportunidades y recomendaciones']}
    />
  );
}
