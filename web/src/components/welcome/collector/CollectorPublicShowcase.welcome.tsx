import { ComingSoonPanel } from '@/components/features/ComingSoon.panel';

export default function CollectorPublicShowcaseWelcome() {
	return (
		<ComingSoonPanel
			title="Showcase Público"
			description="Explora vitrinas públicas y descubre oportunidades para intercambiar o comprar."
			icon="🌍"
			bullets={['Catálogo abierto', 'Filtros rápidos', 'Conexiones entre coleccionistas']}
		/>
	);
}
