"use client";

export function CompanyInspector() {
	return (
		<div className="p-6 space-y-4">
			<h3 className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Resumen empresa</h3>
			<div className="space-y-3">
				<div className="rounded-xl bg-background/20 p-3 text-sm">Indicadores y alertas</div>
				<div className="rounded-xl bg-background/20 p-3 text-sm">Revisión de equipo y roles</div>
			</div>
		</div>
	);
}
