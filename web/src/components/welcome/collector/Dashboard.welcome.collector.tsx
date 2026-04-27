'use client';

import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function DashboardWelcome() {
  return (
    <ComingSoonPanel
      title="Panel"
      description="Tu panel con métricas y accesos rápidos a lo más importante de tu cuenta."
      icon="📊"
      bullets={['Resumen de actividad', 'Métricas de colecciones y mercado', 'Accesos directos a acciones relevantes']}
    />
  );
}
