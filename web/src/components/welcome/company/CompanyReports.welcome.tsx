import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyReportsWelcome() {
  return (
    <ComingSoonPanel
      title="Reports"
      description="Reportes operativos y exportables para el equipo."
      icon="🧾"
      bullets={['Reportes programados', 'Exportación', 'Histórico']}
    />
  );
}
