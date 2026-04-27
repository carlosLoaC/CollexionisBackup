'use client';

const stats = [
  { label: 'Piezas clasificadas (en vivo)', value: 'Próximamente' },
  { label: 'Clanes activos (en vivo)', value: 'Próximamente' },
  { label: 'Rutas locales (en vivo)', value: 'Próximamente' },
  { label: 'Tiempo de respuesta PQRS', value: 'Pruebas' },
];

export function DatosSection() {
  return (
    <section id="datos" className="relative snap-start bg-background/25 backdrop-blur-sm px-6 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Datos relevantes</p>
            <h2 className="text-3xl font-serif font-bold text-foreground">Todo lo que importa, visible</h2>
            <p className="max-w-2xl text-muted-foreground">
              Métricas claras para tus colecciones, clanes y PQRS. Transparencia para decidir rápido.
            </p>
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {stats.map((stat) => (
            <div key={stat.label} className="rounded-2xl border border-border/60 bg-card/70 p-5 text-center shadow-lg backdrop-blur">
              <p className="text-3xl font-bold text-foreground">{stat.value}</p>
              <p className="text-sm text-muted-foreground">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
