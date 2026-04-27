import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemPermissionsWelcome() {
  return (
    <ComingSoonPanel
      title="Permissions"
      description="Permisos finos por módulo y acción."
      icon="🔐"
      bullets={['Políticas', 'Matriz de permisos', 'Auditoría']}
    />
  );
}
