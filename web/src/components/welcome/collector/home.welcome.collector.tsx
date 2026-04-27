import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorHomeWelcome() {
	return (
		<ComingSoonPanel
			title="Inicio"
			description="Un resumen elegante de tu colección: progreso, valor y próximos movimientos."
			icon="✨"
			bullets={['Progreso de colecciones', 'Alertas y oportunidades', 'Accesos rápidos']}
		/>
	);
}

