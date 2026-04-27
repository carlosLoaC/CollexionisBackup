import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyValidationsWelcome() {
  return (
    <ComingSoonPanel
      title="Validations"
      description="Validación de items, variantes y datos antes de publicar."
      icon="✅"
      bullets={['Cola de validación', 'Revisión', 'Aprobación y auditoría']}
    />
  );
}
