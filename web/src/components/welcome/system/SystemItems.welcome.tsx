import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemItemsWelcome() {
  return (
    <ComingSoonPanel
      title="Items"
      description="Gestión de items: alta, edición, moderación y calidad de datos."
      icon="📦"
      bullets={['Listado de items', 'Moderación', 'Atributos y variantes']}
    />
  );
}
