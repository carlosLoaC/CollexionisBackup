import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CommerceMyShowcaseWelcome() {
  return (
    <ComingSoonPanel
      title="My Showcase"
      description="Tu vitrina de comercio: productos y piezas destacadas al público."
      icon="🖼️"
      bullets={['Curación y destacados', 'Visibilidad', 'Acciones rápidas']}
    />
  );
}
