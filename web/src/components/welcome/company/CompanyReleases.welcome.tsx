import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyReleasesWelcome() {
  return (
    <ComingSoonPanel
      title="Releases"
      description="Gestión de lanzamientos: planeación, assets y publicación."
      icon="🚀"
      bullets={['Calendario', 'Assets', 'Publicación']}
    />
  );
}
