import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function SystemUsersWelcome() {
  return (
    <ComingSoonPanel
      title="Users"
      description="Gestión de usuarios de la plataforma: estado, roles y seguridad."
      icon="🧑‍💼"
      bullets={['Listado de usuarios', 'Acciones rápidas', 'Auditoría y sesiones']}
    />
  );
}
