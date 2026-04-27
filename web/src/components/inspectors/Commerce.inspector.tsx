"use client";

export function CommerceInspector() {
	return (
		<div className="p-6 space-y-4">
			<h3 className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Resumen comercio</h3>
			<div className="space-y-3">
				<div className="rounded-xl bg-background/20 p-3 text-sm">Pedidos recientes</div>
				<div className="rounded-xl bg-background/20 p-3 text-sm">Inventario crítico</div>
			</div>
		</div>
	);
}
