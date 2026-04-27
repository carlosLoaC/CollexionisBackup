import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function MyItemsWelcome() {
	return (
		<ComingSoonPanel
			title="Mis ítems"
			description="Gestiona tus ítems y sus copias, con estado, condición y apodos."
			icon="📦"
			bullets={['Agregar copias y apodos', 'Cambiar estado y condición', 'Ver progreso por colección']}
		/>
	);
}

