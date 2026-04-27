import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorSuggestWelcome() {
	return (
		<ComingSoonPanel
			title="Sugerir"
			description="Propón nuevas entradas wiki y ayuda a mejorar la base de conocimiento compartida."
			icon="📝"
			bullets={['Sugerencias guiadas', 'Revisión por sistema', 'Seguimiento de estado']}
		/>
	);
}
