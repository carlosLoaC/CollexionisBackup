---
applyTo: "**/*"
---

# Regla Global: Plan Maestro 2026 (Obligatoria)

Fuente de verdad:
- docs/PLAN_MAESTRO_2026_ARQUITECTURA_TECNICA_FINANCIERA.md

## Mandato

Toda decision tecnica, funcional, comercial y de marketing debe alinearse a este plan.
Ningun cambio se aprueba si rompe:

- Equidad (no pay-to-win).
- Sostenibilidad en free tier (Render/Supabase).
- Objetivo economico 2026 (10M COP acumulados).

## Gate obligatorio por cambio

Antes de implementar o proponer una tarea, validar y explicitar:

1. Que KPI mueve: activacion, retencion, ingresos o confiabilidad.
2. Como protege equidad entre usuarios.
3. Costo incremental de infraestructura.
4. Riesgo de latencia/cold start y mitigacion.
5. Impacto esperado a 7 dias y 30 dias.

Si no cumple los cinco puntos, la tarea se pospone.

## Prioridad operativa

1. Estabilidad mobile y flujos core.
2. Push y notificaciones confiables por dominio.
3. Pasarela de pagos sandbox->live con feature flags.
4. Monetizacion progresiva: comision + planes Advisor/Agent + ads no intrusivos.

## Regla de enfoque mundial

Dado el contexto de alta demanda por estampitas Panini del mundial:

- Priorizar funciones y contenido que aceleren captacion de pioneros y conversion a actividad real.
- Cualquier iniciativa de marketing debe tener CTA a registro pionero y medicion de embudo.
