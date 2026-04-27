'use client';

import { Button } from '@/components/ui/button';

const pqrsFlow = [
  { title: 'Crea tu caso', detail: 'Unifica PQRS: calidad de piezas, soporte de pagos o acompañamiento en envíos.' },
  { title: 'Seguimiento visible', detail: 'Estado, prioridad y dueño del caso siempre presentes en tu panel.' },
  { title: 'Retroalimentación', detail: 'Cierra cada caso con aprendizajes para la comunidad y mejores guías en la wiki.' },
];

export function PqrsSection({ onOpenAuth }: { onOpenAuth?: () => void }) {
  return (
    <section id="pqrs" className="relative snap-start bg-background/25 backdrop-blur-sm px-6 py-16 sm:py-20">
      <div className="mx-auto grid max-w-7xl gap-10 md:grid-cols-[1fr_1fr] md:items-center">
        <div className="space-y-4">
          <p className="text-sm uppercase tracking-[0.2em] text-muted-foreground">PQRS y soporte</p>
          <h2 className="text-3xl font-serif font-bold text-foreground">Soporte claro y trazable</h2>
          <p className="text-muted-foreground">
            Centralizamos PQRS para que siempre sepas en qué estado está tu solicitud y quién la lleva. Concluye cada caso con aprendizajes y mejoras para todos.
          </p>
          <div className="space-y-3">
            {pqrsFlow.map((step) => (
              <div key={step.title} className="rounded-xl border border-border/60 bg-card/70 px-4 py-3">
                <h3 className="text-lg font-semibold">{step.title}</h3>
                <p className="text-sm text-muted-foreground">{step.detail}</p>
              </div>
            ))}
          </div>
          {onOpenAuth && <Button onClick={onOpenAuth}>Crear cuenta</Button>}
        </div>
        <div className="space-y-4 rounded-2xl border border-border/60 bg-gradient-to-br from-background/20 to-card/70 p-6 shadow-lg backdrop-blur">
          <h3 className="text-xl font-semibold">Seguimiento rápido</h3>
          <p className="text-sm text-muted-foreground">
            Mueve tus PQRS sin perderte: estados, responsables y tiempos estimados siempre visibles. El registro queda anclado en el encabezado para entrar cuando quieras.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="rounded-xl bg-background/20 px-4 py-3 text-sm">Prioridades automáticas según impacto.</div>
            <div className="rounded-xl bg-background/20 px-4 py-3 text-sm">Alertas en tiempo real y enrutamiento a expertos.</div>
            <div className="rounded-xl bg-background/20 px-4 py-3 text-sm">Historial exportable para auditorías.</div>
            <div className="rounded-xl bg-background/20 px-4 py-3 text-sm">Encuestas rápidas tras cada cierre.</div>
          </div>
        </div>
      </div>
    </section>
  );
}
