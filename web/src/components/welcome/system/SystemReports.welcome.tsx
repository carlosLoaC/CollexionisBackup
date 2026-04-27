import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemReportsWelcome() {
  return (
    <ComingSoonPanel
      title="Reports"
      description="Reportes operativos, programados y exportables."
      icon="📄"
      bullets={['Reportes', 'Exportación', 'Histórico']}
    />
  );
}
