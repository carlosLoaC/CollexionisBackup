// components/seccions/ExploraSection.tsx
'use client';

import { Button } from '@/components/ui/button';

const modules = [
  {
    title: 'Vitrinas vivas',
    description:
      'Organiza y presume colecciones con fichas enriquecidas, fotos y etiquetas inteligentes.',
  },
  {
    title: 'Clanes y comunidad',
    description: 'Une coleccionistas por intereses; comparte hallazgos, debates y retos semanales.',
  },
  {
    title: 'Rutas de exploración',
    description:
      'Mapea ferias, subastas y rutas urbanas para encontrar piezas únicas en cualquier ciudad.',
  },
  {
    title: 'Agenda y recordatorios',
    description: 'Alertas de lanzamientos, mantenimientos y seguimientos de pedidos o avalúos.',
  },
  {
    title: 'Wiki curada',
    description:
      'Guías rápidas, glosarios y procedencias verificadas para catalogar con confianza.',
  },
  {
    title: 'Métricas y reportes',
    description:
      'Valor estimado, rareza, trazabilidad y salud de tus colecciones en un panel claro.',
  },
];

export default function ExploraSeccion({ onOpenAuth }: { onOpenAuth?: () => void }) {
  return (
    <section id="explorar" className="relative snap-start bg-background/25 backdrop-blur-sm px-6 py-16 sm:py-20">
      <div className="mx-auto max-w-7xl space-y-10">
        <div className="flex flex-col gap-3 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">
              Módulos clave
            </p>
            <h2 className="text-3xl font-serif font-bold text-foreground">Explora Collexionis</h2>
            <p className="max-w-2xl text-muted-foreground">
              Descubre cómo gestionas tus piezas, conectas con la comunidad y sigues rutas para
              encontrar nuevas reliquias.
            </p>
          </div>
          {onOpenAuth && (
            <Button variant="secondary" onClick={onOpenAuth}>
              Crear cuenta
            </Button>
          )}
        </div>

        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {modules.map((module) => (
            <div
              key={module.title}
              className="group flex h-full flex-col gap-3 rounded-2xl border border-border/60 bg-card/70 p-5 shadow-lg backdrop-blur transition hover:-translate-y-1"
            >
              <div className="h-10 w-10 rounded-full bg-accent/20" />
              <h3 className="text-xl font-semibold">{module.title}</h3>
              <p className="text-sm text-muted-foreground">{module.description}</p>
              <div className="mt-auto pt-2 text-sm text-accent">Ver detalles →</div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
