# Plan Maestro 2026 Collexionis

Estado: Documento rector unico.
Vigencia: Desde hoy hasta cierre 2026.
Prioridad: Cualquier decision tecnica, funcional, comercial o de marketing debe alinearse a este plan.

## 1) Mision y objetivo economico

- Mision: Lanzar y escalar Collexionis con enfoque mobile-first, justicia competitiva y sostenibilidad financiera.
- Objetivo economico: Cerrar 2026 con al menos 10.000.000 COP de ingresos acumulados.
- Restriccion operativa: Mantener infraestructura en plan free de Render y Supabase mientras no comprometa confiabilidad critica.

## 2) Principios no negociables

- Equidad total: No se permite pay-to-win ni ventajas competitivas por pagar.
- Beneficios pagos permitidos: Productividad personal, velocidad operativa, automatizacion, conveniencia, analitica.
- Prohibido en planes pagos: Mejor ranking de visibilidad injusta, prioridad en matching contra otros usuarios, alteracion de resultados de votaciones o mercado.
- Regla KPI: Toda tarea debe impactar activacion, retencion, ingresos o confiabilidad.
- Regla de foco: Si una tarea no mueve KPI, se pospone.

## 3) Arquitectura tecnica de supervivencia (free tier)

### 3.1 Render

- Politica: Tolerar cold start, nunca combatir cold start con keep-alive masivo.
- Prohibido: Cron de ping permanente, loops de health internos, heartbeat entre servicios.
- Requerido:
  - Timeout resiliente en llamadas inter-servicio criticas.
  - Fire-and-forget para side effects no criticos (notificaciones, tareas diferidas, auditorias no bloqueantes).
  - Jobs batch por ventana, no por evento cuando no sea estrictamente necesario.

### 3.2 Supabase/Postgres

- Requerido:
  - Contadores denormalizados + triggers atomicos para evitar scans globales.
  - O(1) o O(log n) por accion de usuario.
  - Backfills one-shot idempotentes.
  - TTL y limpieza de logs/eventos no esenciales.
- Prohibido:
  - Recalculo global en cada mutacion.
  - Consultas sin indice en tablas calientes.

### 3.3 Operacion local-first

- Desarrollo y QA funcional: local por defecto.
- Remoto: solo smoke tests finales y verificaciones de red/dispositivo real.
- Deploy por lotes pequenos + checklist + rollback simple.

### 3.4 Composed Reads (vinculante)

Metrica que minimizamos: **horas-CPU acumuladas en Render free (limite 750 h/mes
sumadas entre todos los services)**. Latencia percibida es secundaria mientras
no se rompa el primer paint.

Reglas:

- Toda pantalla de primer-paint en mobile DEBE consumir un unico endpoint
  compuesto que devuelva el envelope completo necesario para el render inicial.
  Las mutaciones permanecen granulares (testeables, retryables).
- El composed endpoint es un orquestador delgado: `Promise.all` sobre Prisma
  con queries simples e indexadas. Prohibido inventar JOINs nuevos o calculos
  derivados que el cliente puede hacer (CPU del movil es gratis para nosotros;
  CPU de Render no).
- El cliente recibe DTOs casi crudos y termina el formato/orden/derivaciones
  cosmeticas localmente.
- Cada composed endpoint expone TTL cache de respuesta en el cliente
  (15-60 s segun volatilidad). Esta capa es la diferencia entre un free tier
  viable y reventarlo.
- Ownership unico en mobile: el context dueño del slice (Notifications, Auth,
  Trading) absorbe los datos del envelope; los demas consumidores LEEN del
  context, jamas refetchean por su cuenta.
- Mutaciones invalidan claves especificas del cache (no flush total).
- Fallback granular existe pero se prueba, no se asume.

Endpoints compuestos previstos (mobile-first):

- `GET /composed/home` — user, plan, balance, feed, unreadCount, pendingTrades.
- `GET /composed/library` — collections[], counters, suggestions.
- `GET /composed/vitrina` — publicMatches, myMatches, feed, myOffers, unreadCount.
- `GET /composed/profile/:id` — profile, settings, collections, transactions, unreadCount.
- `GET /composed/notifications-center` — items[], unreadCount, filters.

Migracion en orden de frecuencia de uso, no de antiguedad. Una pantalla por
commit, smoke test en device, metricas antes/despues (#requests/sesion,
tiempo wall-clock del handler, requests evitadas via TTL cache).

Trade-off aceptado: ~50-150 ms peor latencia eventual a cambio de menos
horas-CPU en Render. Mitigacion: skeleton inmediato + datos progresivos.

## 4) Producto y monetizacion (sin romper equidad)

## 4.1 Fuentes de ingresos 2026

- Comision por transaccion entre usuarios.
- Suscripciones de productividad: Advisor y Agent.
- Publicidad no intrusiva.

Mix objetivo recomendado:

- 45% comisiones.
- 35% suscripciones.
- 20% publicidad.

## 4.2 Planes de tokens (sin ventaja injusta)

### Plan Advisor

- Proposito: Ayudar al usuario a tomar mejores decisiones de compra/venta/seguimiento.
- Incluye:
  - Alertas inteligentes.
  - Recomendaciones de oportunidad.
  - Resumenes de mercado por coleccion.
- No incluye:
  - Prioridad de matching sobre otros.
  - Boost oculto en resultados.

### Plan Agent

- Proposito: Automatizar tareas repetitivas del usuario.
- Incluye:
  - Automatizacion de busquedas y alertas.
  - Rutinas configurables del usuario.
  - Seguimiento avanzado y recordatorios.
- No incluye:
  - Alteracion de reglas de mercado.
  - Ventaja competitiva estructural sobre usuarios free.

## 4.3 Comisiones marketplace

- Comision baja y transparente.
- Publicar formula de cobro visible en UI.
- Comision igual para todos por tipo de operacion.

## 4.4 Publicidad

- Prioridad: Maximo ingreso sin degradar UX.
- Politica:
  - Frecuencia limitada por sesion.
  - Sin bloquear funciones criticas.
  - Sin interrumpir chat ni confirmaciones sensibles de transaccion.

## 5) Plan mundial Panini (aceleracion inmediata)

Hipotesis: El trafico emocional del mundial multiplica captacion y conversion temprana.

Ejecucion inmediata:

- Semana 1:
  - Campana de expectativa en TikTok, Instagram y Facebook.
  - CTA unico: registro de pioneros.
  - Contenido diario corto: faltantes, intercambios, hallazgos raros, historias de coleccionistas.
- Semana 2:
  - Activacion de prueba social: publicaciones de actividad real en marketplace.
  - Promocion cruzada con comunidades de coleccionismo.
- Semana 3 en adelante:
  - Ciclo semanal medir-ajustar: hooks, retencion, conversion a pionero.

Objetivo funnel:

- Alcance social -> click -> registro pionero -> activacion app -> primera accion de mercado.

## 6) Ruta de ejecucion tecnica (de hoy a produccion)

### Fase A: Estabilidad mobile y notificaciones

- Cerrar bugs criticos tab por tab.
- Push operativo en dispositivo real con registro de token validado.
- Notificaciones separadas por dominio:
  - Governance/operatividad en tab Notifications.
  - Chat push navegando al hilo de chat, no a Notifications.

### Fase B: Cobro y pasarela

- Integracion de pasarela con modo sandbox completo.
- Telemetria de embudo de pago.
- Feature flag para activacion de cobro real.

### Fase C: Monetizacion controlada

- Lanzar comision baja.
- Lanzar Advisor y Agent con beneficios de productividad.
- Lanzar publicidad con frequency cap y medicion de impacto en retencion.

## 7) KPIs de gobierno semanal

- Activacion D1.
- Retencion D7 y D30.
- GMV mensual.
- Conversion a pago.
- Ingreso acumulado vs meta 10M COP.
- Costo infra por usuario activo.
- Tasa de error y crash-free.

Semaforo de decisiones:

- Verde: impacta KPI y respeta equidad.
- Amarillo: impacta KPI pero requiere mitigacion de riesgo tecnico/UX.
- Rojo: no impacta KPI o rompe equidad -> no se implementa.

## 8) Protocolo de decisiones (obligatorio)

Antes de aprobar cualquier cambio, responder:

1. Que KPI mueve.
2. Como protege equidad.
3. Costo de infraestructura incremental.
4. Riesgo de cold start/latencia.
5. Resultado esperado en 7 y 30 dias.

Si no hay respuesta clara en los cinco puntos, el cambio no entra.

## 9) Definicion de exito al 31 dic 2026

- 10M COP o mas de ingreso acumulado.
- Producto estable en mobile con flujos core confiables.
- Economia operando sin pay-to-win.
- Infraestructura sostenible y migrable a planes pagos con flujo de caja propio.
