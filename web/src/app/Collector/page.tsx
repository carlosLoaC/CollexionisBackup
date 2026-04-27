'use client';

import { CollectorHomePanel } from '@/components/features/CollectorHome.panel';

export default function CollectorHomePage() {
	// ✅ Cargar panel directamente, sin bloquear con fullscreen loader
	// El panel maneja su propio loading state interno
	return <CollectorHomePanel />;
}
