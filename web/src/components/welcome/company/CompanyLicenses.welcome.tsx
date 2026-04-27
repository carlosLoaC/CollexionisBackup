import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyLicensesWelcome() {
  return (
    <ComingSoonPanel
      title="Licenses"
      description="Licencias, acuerdos y uso de marca asociados a colecciones."
      icon="📖"
      bullets={['Listado', 'Estados', 'Vigencias']}
    />
  );
}
