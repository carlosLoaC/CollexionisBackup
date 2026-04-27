import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemAuditWelcome() {
  return (
    <ComingSoonPanel
      title="Audit"
      description="Auditoría: eventos, cambios críticos y trazabilidad."
      icon="🧾"
      bullets={['Logs', 'Filtros', 'Exportación']}
    />
  );
}
