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

### 3.4 Minimización de horas-CPU Render (vinculante)

Métrica que minimizamos: **horas-CPU acumuladas en Render free
(límite 750 h/mes sumadas entre todos los services)**. Latencia
percibida es secundaria mientras no se rompa el primer paint.

#### Realidad arquitectónica

La aplicación está construida con microservicios independientes
(auth, inventory, trading, social, notifications, profile, etc.),
sin BFF/api-gateway único. Esto cambia las palancas válidas para
minimizar horas Render:

- Crear un BFF nuevo solo para componer respuestas **suma** un
  proceso más a Render. Costo neto: peor.
- Que un microservicio existente componga llamando por HTTP a otros
  microservicios ejecuta los **mismos N handlers + 1 más**. Costo
  neto: peor.
- Que un microservicio existente lea tablas de otros dominios
  directamente para componer rompe el aislamiento de dominios y
  bloquea la migración futura a un BFF real.

#### Palancas válidas (en orden de impacto)

1. **TTL cache cliente con invalidación quirúrgica.**
   Reduce N requests por sesión a 1, sin tocar el backend. Cada API
   de lectura define un TTL razonable (15-60 s pantallas frecuentes,
   3-10 min datos estables como plan/balance/profile). Mutaciones
   invalidan claves específicas.
2. **In-flight GET coalescer.** Ya implementado: requests
   simultáneas idénticas comparten una sola promesa.
3. **Ownership único cliente.** El context dueño del slice
   (Notifications, Auth, Trading) es la única fuente de verdad;
   las pantallas LEEN del context, jamás refetchean por su cuenta.
4. **Reducir frecuencia de polls.** Idle polls a 300 s mínimo.
   AppState/active solo refresca con anti-stampede (>= 30 s desde
   el último fetch).
5. **Diferir requests no-críticas.** Health checks, métricas de
   panel admin, analytics: ejecutan después del primer paint, no
   en el `Promise.all` de carga inicial.
6. **Composed reads diferidos hasta que exista un BFF natural.**
   Cuando migremos a Render paid o introduzcamos un Cloudflare
   Worker gratuito como gateway, los endpoints `/composed/*`
   vuelven a ser la palanca #1.

#### Reglas operativas hoy

- Pantallas (Vitrina, Profile, Library, Home) que hacen
  `Promise.all` de varias lecturas: aceptable. Lo que NO es
  aceptable es que cada apertura de la pantalla relance todas las
  lecturas; con TTL cache las repetidas se sirven del cache.
- Fan-outs cliente que duplican lo que ya tiene un context (p. ej.
  `notificationsApi.getUnreadCount` cuando `NotificationsContext`
  ya lo provee): SE ELIMINAN.
- Mutaciones permanecen granulares.

### 3.5 Local-first como modelo dominante (vinculante)

Para todo dominio cuyos datos sean **propiedad del usuario que los lee**
(inventory, wishlist, settings, profile propio, wallet/balance projection),
el modelo es local-first:

- **Hidratación instantánea desde AsyncStorage al startup.** Pinta UI en
  ms, sin red.
- **Sync inicial solo si stale.** Pull al server SOLO cuando el snapshot
  local supera el `STALE_THRESHOLD_MS` (defaults: inventory 24 h,
  settings 7 d, wallet 5 min, profile 24 h).
- **Mutaciones optimistas.** Cambian el store local inmediatamente y van
  a la outbox persistente (`mobile/utils/mutation-outbox.ts` + colas
  por dominio). El usuario ve el cambio en ms; el PATCH/POST se procesa
  en background con retry.
- **Pull-to-refresh manual** sigue disponible para forzar sync.
- **Multi-device:** al login en otro dispositivo el sync inicial trae
  el server-state. Outbox pendiente del device viejo se concilia al
  reconectar (resolución last-write-wins por defecto; conflicto
  reportado al usuario solo si el server rechaza).

#### Tiers de dominio

- **Tier A — Local-first puro:** inventory, wishlist, settings, profile
  propio. STALE_THRESHOLD largo (24 h+). Cero refetch automático en
  re-aperturas de pantalla.
- **Tier B — TTL cache:** datos compartidos/derivados que cambian
  externamente (currency rates, geo, wiki catalog, marketplace stats,
  social feed). TTL 30 s a 1 h según volatilidad.
- **Tier C — Refetch siempre:** chat activo, marketplace público en
  tiempo real cuando el usuario lo está mirando. Caso minoritario.
- **Tier D — Realtime (diferido):** WebSocket / Supabase Realtime.
  Pendiente de Render paid o gateway alternativo.

#### Reglas duras

- Persistir snapshots tras cada cambio (debounced) con timestamp.
- `bootstrap*Store()` al startup hidrata desde AsyncStorage antes de
  cualquier render.
- Mutaciones afectan local + outbox SIEMPRE; nunca esperan al server
  para reflejar en UI.
- Endpoints `?since=<timestamp>` se introducen cuando el pull completo
  empiece a doler (no antes — YAGNI).
- Si AsyncStorage se vuelve insuficiente (>5 MB sostenido), migramos
  a `expo-sqlite`. Hoy AsyncStorage es suficiente.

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

## 10) Metas calibradas de lanzamiento y enganche (vinculantes)

Calibracion basada en datos publicos del mercado coleccionable colombiano y benchmarks LatAm de apps similares. Cada cifra es objetivo medible, no aspiracional.

### 10.1 Captacion de pioneros (90 dias post-lanzamiento)

- Pesimista: 2.000 pioneros verificados. Implica seguir iterando captacion antes de escalar marketing.
- Medio (objetivo central): 5.000 pioneros verificados. Aporte minimo planeado al modelo.
- Optimista: 10.000 pioneros verificados. Habilita aceleracion de marketing pago y expansion temprana LatAm.

### 10.2 Conversion a pago

- Suscripcion PLUS objetivo: 5% de pioneros activos mensuales. Minimo aceptable 3%.
- Suscripcion PRO objetivo: 1% de pioneros activos mensuales. Minimo aceptable 0.5%.
- Compra de bundles oportunistas: 8% de pioneros activos mensuales. Minimo aceptable 3%.

### 10.3 Volumen marketplace

- Transacciones objetivo: 500 buy-now por mes en regimen normal.
- Ticket promedio objetivo: 8.000 COP. Tickets medios (10k-50k) son el rango con mayor margen.
- Comision Collexionis sobre marketplace: 10% (incluye buffer ante cambios de pasarela).

### 10.4 Ingresos mensuales y anuales por escenario

Calculado con 5.000 pioneros, conversion media, sin Mundial-spike:

- Suscripciones PLUS (250 usuarios): 5.000.000 COP/mes.
- Suscripciones PRO (50 usuarios): 2.000.000 COP/mes.
- Bundles tokens (400 compras/mes): 1.200.000 COP/mes.
- Comision marketplace (500 txns x 8k x 10%): 400.000 COP/mes.
- Total bruto: 8.6M COP/mes.
- Costos operativos estimados (Wompi + infra + soporte): 1.2M COP/mes.
- Neto realista: 7.4M COP/mes -> ~88M COP/ano.

Multiplo sobre meta 10M COP: 8.8x en escenario medio, 1.4x en pesimista, 21x en optimista. La meta de 10M deja de ser techo y pasa a ser umbral minimo de exito.

### 10.5 Metricas de retencion y salud del producto

- D1 activacion: 60% minimo (usuario completa onboarding + abre wishlist).
- D7 retencion: 35% minimo.
- D30 retencion: 18% minimo.
- Crash-free sessions: 99.5% minimo.
- Latencia p95 activacion Asesor/Agente: < 800ms.

### 10.6 Metricas de economia de tokens (closed beta)

- Tiempo medio hasta agotar grant pionero (500 tokens): meta 10-15 dias. Si > 30 dias -> precios demasiado bajos. Si < 5 dias -> demasiado caros, ajustar margen.
- Distribucion del cobro real por activacion: 60% en piso (5 tk advisor / 15 tk agent), 30% en rango medio, 10% en cap por valor de mercado.
- Tasa de devolucion (refund tier mistake_cancel <=24h): meta < 10% (mas alto indica friccion de UX, no error real).
- Conversion paywall al agotar grant: 12% minimo (pionero que llega a 0 tokens compra bundle o PLUS).

### 10.7 Mix de pagos esperado

- Nequi: 55-65% de las transacciones.
- Bancolombia boton: 15-20%.
- Daviplata: 8-12%.
- PSE: 10-15% (solo montos >= 20.000 COP).
- Tarjeta: 0% (excluida por politica).

### 10.8 Limites antifraude y regulatorios beta

- Maximo 200.000 COP por transaccion marketplace.
- Maximo 5.000.000 COP acumulados por usuario antes de KYC ampliado.
- Operacion solo Colombia hasta cierre de closed beta.
- Payouts a vendedores: manuales en beta, automatizados en Beta-2.

### 10.9 Cadencia de medicion

- Diario: crash-free, latencia, errores.
- Semanal: activacion, retencion, conversion, GMV, ingresos acumulados.
- Mensual: revision completa de fees Wompi, ajuste de buffer, recalibracion de precios PLUS/PRO/bundles si retencion D30 baja.

Cualquier desviacion mayor al 30% sostenida por dos semanas activa revision de calibracion del Plan Maestro.
