import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceLocationsWelcome() {
  return (
    <ComingSoonPanel
      title="Locations"
      description="Sucursales y ubicaciones: stock, horarios y visibilidad."
      icon="📍"
      bullets={['Ubicaciones', 'Horarios', 'Inventario por ubicación']}
    />
  );
}
