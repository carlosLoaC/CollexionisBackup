import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemRolesWelcome() {
  return (
    <ComingSoonPanel
      title="Roles"
      description="Gestión de roles: definición, asignación y auditoría."
      icon="🧩"
      bullets={['Listado de roles', 'Asignación', 'Auditoría']}
    />
  );
}
