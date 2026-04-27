import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorWikiWelcome() {
  return (
    <ComingSoonPanel
      title="Wiki"
      description="Consulta y contribuye a la base de conocimiento de coleccionismo."
      icon="📚"
      bullets={['Artículos destacados', 'Búsqueda avanzada', 'Contribuciones y reputación']}
    />
  );
}
