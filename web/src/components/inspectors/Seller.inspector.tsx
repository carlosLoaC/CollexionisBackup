"use client";

export function SellerInspector() {
	return (
		<div className="p-6 space-y-4">
			<h3 className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Resumen vendedor</h3>
			<div className="space-y-3">
				<div className="rounded-xl bg-background/20 p-3 text-sm">Ofertas activas</div>
				<div className="rounded-xl bg-background/20 p-3 text-sm">Reputación y alertas</div>
			</div>
		</div>
	);
}
