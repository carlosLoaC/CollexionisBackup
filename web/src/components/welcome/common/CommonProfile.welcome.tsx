import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function ProfileWelcome() {
  return (
    <ComingSoonPanel
      title="Perfil"
      description="Tu perfil estará disponible aquí (datos básicos, preferencias y configuración de cuenta)."
      icon="👤"
      bullets={['Datos de cuenta', 'Seguridad y sesiones', 'Preferencias de visualización']}
    />
  );
}
