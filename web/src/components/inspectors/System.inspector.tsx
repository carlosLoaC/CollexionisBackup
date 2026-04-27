"use client";

export function SystemInspector() {
	return (
		<div className="p-6 space-y-4">
			<h3 className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Actividad</h3>
			<div className="space-y-3">
				<div className="rounded-xl bg-background/20 p-3 text-sm">
					Sin eventos recientes.
				</div>
				<div className="rounded-xl bg-background/20 p-3 text-sm">
					Auditorías y alertas aparecerán aquí.
				</div>
			</div>
		</div>
	);
}
