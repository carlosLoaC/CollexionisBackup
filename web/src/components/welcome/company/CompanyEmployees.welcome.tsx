import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CompanyEmployeesWelcome() {
  return (
    <ComingSoonPanel
      title="Empleados"
      description="Gestiona roles, permisos y acceso del equipo."
      icon="👥"
      bullets={['Listado de empleados', 'Roles y permisos', 'Invitaciones y estados']}
    />
  );
}
