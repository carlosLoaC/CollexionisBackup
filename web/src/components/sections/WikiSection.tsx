'use client';

import { Button } from '@/components/ui/button';

const wikiHighlights = [
  'Tutoriales cortos para catalogar y cuidar piezas.',
  'Historias y procedencias verificados por la comunidad.',
  'Hilos destacados con fotos de alta calidad y buenas prácticas.',
];

export function WikiSection({ onOpenAuth, onScrollTo }: { onOpenAuth?: () => void; onScrollTo?: (id: string) => void }) {
  return (
    <section id="wiki" className="relative snap-start bg-gradient-to-b from-background/25 to-background/15 backdrop-blur-sm px-6 py-16 sm:py-20">
      <div className="mx-auto flex max-w-7xl flex-col gap-12 md:flex-row md:items-center">
        <div className="flex-1 space-y-4">
          <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Wiki y comunidad</p>
          <h2 className="text-3xl font-serif font-bold text-foreground">Todo documentado y curado</h2>
          <p className="text-muted-foreground">
            Construimos una wiki viva con la comunidad: desde cuidados básicos hasta historias de procedencia. Destacamos contenido verificado para que catalogar sea sencillo.
          </p>
          <div className="space-y-3">
            {wikiHighlights.map((item) => (
              <div key={item} className="flex items-start gap-3 rounded-xl border border-border/60 bg-card/70 px-4 py-3">
                <span className="mt-1 h-2.5 w-2.5 rounded-full bg-accent" />
                <p className="text-sm">{item}</p>
              </div>
            ))}
          </div>
          <div className="flex gap-3">
            {onOpenAuth && <Button onClick={onOpenAuth}>Crear cuenta</Button>}
            {onScrollTo && (
              <Button variant="ghost" onClick={() => onScrollTo('pqrs')}>
                Ir a PQRS
              </Button>
            )}
          </div>
        </div>

        <div className="flex-1 space-y-4 rounded-2xl border border-border/60 bg-card/70 p-6 shadow-lg backdrop-blur">
          <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Radar de historias</p>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-xl bg-background/20 p-4">
              <h3 className="text-lg font-semibold">Curaduría</h3>
              <p className="text-sm text-muted-foreground">Moderadores revisan procedencias y agregan fuentes confiables.</p>
            </div>
            <div className="rounded-xl bg-background/20 p-4">
              <h3 className="text-lg font-semibold">Guías rápidas</h3>
              <p className="text-sm text-muted-foreground">Fichas cortas para limpieza, embalaje y valoración inicial.</p>
            </div>
            <div className="rounded-xl bg-background/20 p-4">
              <h3 className="text-lg font-semibold">Debates</h3>
              <p className="text-sm text-muted-foreground">Hilos temáticos y votos de la comunidad para destacar buenas prácticas.</p>
            </div>
            <div className="rounded-xl bg-background/20 p-4">
              <h3 className="text-lg font-semibold">Recorridos</h3>
              <p className="text-sm text-muted-foreground">Mapas colaborativos con fotos, reseñas y horarios de sitios clave.</p>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
