'use client';

import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function OffersWelcome() {
  return (
    <ComingSoonPanel
      title="Ofertas"
      description="Aquí podrás ver y gestionar ofertas relacionadas con tus artículos."
      icon="📬"
      bullets={['Ofertas recibidas y enviadas', 'Acciones rápidas para aceptar o rechazar', 'Historial de negociaciones']}
    />
  );
}
