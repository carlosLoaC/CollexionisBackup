'use client';

import { Button } from '@/components/ui/button';

export function ConocenosSection({ onScrollTo }: { onScrollTo?: (id: string) => void }) {
  return (
    <section id="conocenos" className="relative snap-start bg-background/25 backdrop-blur-sm px-6 py-16 sm:py-20">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1.1fr_0.9fr] md:items-center">
        <div className="space-y-4">
          <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">Conócenos</p>
          <h2 className="text-3xl font-serif font-bold text-foreground">Nacimos de coleccionistas para coleccionistas</h2>
          <p className="text-muted-foreground">
            Collexionis reúne expertos en catalogación, tecnología y comunidad. Nuestro foco: preservar historias, conectar clanes y responder rápido cuando algo falla.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            {[
              'Equipo multidisciplinario con experiencia en museos y ferias.',
              'Hoja de ruta pública y priorizada con la comunidad.',
              'Soporte humano, no solo bots, para resolver tus PQRS.',
              'Énfasis en seguridad: cifrado, respaldos y trazabilidad.',
            ].map((item) => (
              <div key={item} className="rounded-xl border border-border/60 bg-card/70 px-4 py-3 text-sm text-foreground">
                {item}
              </div>
            ))}
          </div>
        </div>
        <div className="space-y-4 rounded-2xl border border-border/60 bg-gradient-to-br from-accent/20 via-background/40 to-background/10 p-6 shadow-lg backdrop-blur">
          <h3 className="text-xl font-semibold">Sigue explorando</h3>
          <p className="text-sm text-muted-foreground">
            Baja para ver estadísticas, módulos y cierra con unirte a la comunidad. El registro queda guardado en el encabezado mientras exploras.
          </p>
          <div className="flex flex-wrap gap-3">
            {onScrollTo && (
              <>
                <Button size="sm" onClick={() => onScrollTo('datos')}>Ver datos</Button>
                <Button size="sm" variant="secondary" onClick={() => onScrollTo('pqrs')}>PQRS y soporte</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
