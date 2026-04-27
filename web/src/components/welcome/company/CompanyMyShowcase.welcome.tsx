import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyMyShowcaseWelcome() {
  return (
    <ComingSoonPanel
      title="My Showcase"
      description="Vitrina de empresa: destacados, lanzamientos y catálogos públicos."
      icon="🖼️"
      bullets={['Destacados', 'Lanzamientos', 'Visibilidad']}
    />
  );
}
