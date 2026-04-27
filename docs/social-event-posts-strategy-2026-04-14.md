# SOCIAL Event-Driven Posts Strategy - 2026-04-14

## Objetivo
Definir un sistema de publicaciones para inicio (feed) donde:
1. Usuarios crean posts manuales.
2. Collexionis genera posts automaticos basados en eventos reales del ecosistema coleccionista.
3. El feed balancea relevancia personalizada y descubrimiento de nuevas colecciones.

Este documento prioriza mobile beta (activacion, retencion, confiabilidad) y evita redundancia con Wiki.

## Estado actual (resumen tecnico)
1. Existe dominio social con posts, likes, comentarios y feed compuesto.
2. Existen tipos de card en feed para eventos de sistema, pero no hay pipeline consolidado de evento->post.
3. Existe modelo SystemPost en Prisma, pero no se explota de forma sistematica.
4. No hay segmentacion robusta por intereses (tag/publisher/coleccion) en visualizacion de posts.

## Decisiones de producto

### 1. Modelo de feed recomendado (hibrido)
No cerrar totalmente el feed solo a lo que el coleccionista ya posee.

Razon:
1. Wiki ya cubre auditoria de lo conocido/poseido.
2. Inicio debe impulsar descubrimiento (nuevas lineas de coleccion) para aumentar profundidad de uso y oportunidad comercial.
3. Cerrar ambos (Wiki + Feed) a lo conocido genera redundancia y limita expansion de interes.

Politica recomendada de distribucion:
1. 70% contenido relevante (segun perfil/interes/historial).
2. 20% descubrimiento adyacente (mismo deporte/era/publisher relacionado).
3. 10% exploracion global (top eventos del ecosistema, alta importancia).

### 2. Tipos de posts
1. USER_POST: generado por usuarios.
2. SYSTEM_EVENT_POST: generado por eventos verificables.
3. CURATED_EDITORIAL_POST (fase posterior): editorial de marca/manual.

## Taxonomia milimetrica de eventos (sistema)

### A. Eventos de mercado
1. Primera venta registrada de item/version.
2. Nuevo maximo historico de precio (ATH).
3. Nuevo minimo historico de precio (ATL).
4. Variacion abrupta de precio (+/-X% en ventana temporal).
5. Aceleracion de volumen de transacciones en item/coleccion.
6. Cambio de tendencia (ej: 4 semanas al alza -> quiebre).
7. Incremento de spread marketplace (precio max vs min se dispara).

Payload minimo:
1. entidad (item/itemVersion/collection).
2. metricas clave (precio previo, nuevo precio, variacion %).
3. muestra temporal (24h/7d/30d).
4. confianza/fuente.

### B. Eventos de rareza y catalogo
1. Nueva variante reportada y validada (ej: paralelo, error card).
2. Reclasificacion de rareza (Rare -> Epic, etc).
3. Actualizacion de checklist oficial (items agregados/deprecados).
4. Confirmacion de serial range o correccion de metadata critica.

Payload minimo:
1. entidad afectada.
2. cambio old->new.
3. fuente de validacion.
4. impacto estimado (alcance en holders/watchers).

### C. Eventos de adopcion y comunidad
1. Primera copia encontrada en plataforma (global y por region).
2. Primer holder por pais/ciudad (si aplica privacidad agregada).
3. Hitos de holders: 10/100/1000 holders.
4. Hitos de wishlist: item entra en top watchlist.
5. Item/coleccion tendencia (engagement velocity).

Payload minimo:
1. conteos y delta.
2. ventana temporal.
3. segmento geografico (si permitido).

### D. Eventos de trading social
1. Primer intercambio completado de item/version.
2. Hito de transacciones completadas para una coleccion.
3. Ratio de cierre de ofertas por entidad (sube/baja).
4. Tiempo medio de cierre por tipo de activo.

Payload minimo:
1. entidad.
2. conteos y conversion.
3. comparativa con baseline historico.

### E. Eventos de governance/wiki (calidad de datos)
1. Nueva coleccion aprobada.
2. Nuevo publisher aprobado.
3. Nuevo tag aprobado.
4. Correccion critica de metadata aplicada.
5. Variantes rechazadas por baja confianza (informativo interno/opcional publico).

Payload minimo:
1. entidad governance.
2. estado de aprobacion/revision.
3. metadatos clave para descubrimiento.

## Severidad y prioridad de publicacion
Cada evento debe tener score de prioridad para evitar spam.

score = impacto * novedad * confiabilidad * relevanciaGlobal

Niveles:
1. P0 (breaking): ATH fuerte, variante validada de alto impacto, nuevos lanzamientos top.
2. P1 (alto): cambios significativos y tendencia sostenida.
3. P2 (medio): hitos de adopcion moderada.
4. P3 (bajo): ruido operativo, consolidable en resumen diario.

Reglas anti-ruido:
1. Deduplicacion por fingerprint(eventType+entityId+window).
2. Cooldown por entidad/evento (ej: no repetir ATH en <6h si cambio <1%).
3. Agrupacion digest para P2/P3.

## Segmentacion de audiencia

### Segmentacion directa
1. Por tags seguidos.
2. Por publishers seguidos.
3. Por colecciones seguidas/poseidas.
4. Por deporte/liga/era preferida.

### Segmentacion por comportamiento
1. Interacciones recientes (likes, comments, watchlist).
2. Conversion historica por categoria (click->trade, click->follow).
3. Afinidad inferida por sesiones.

### Regla de entrega final
1. Si evento es P0: elegible para casi todos (exploracion global).
2. Si P1/P2/P3: filtrar primero por relevancia; incluir cupo exploracion segun ratio 70/20/10.
3. Nunca bloquear completamente descubrimiento.

## Propuesta tecnica de arquitectura (MVP)

### Fase 1 (rapida, segura)
1. Crear pipeline en automatics: social-event-publisher job.
2. Consumir fuentes de eventos (trading/wiki/catalog stats) via polling o tabla de eventos.
3. Generar SystemPost + Post vinculado (o Post tipado con metadata de sistema).
4. Inyectar al feed compuesto como SYSTEM_EVENT.

### Fase 2 (segmentacion)
1. Agregar metadatos de targeting al post de sistema:
   - targetTags[]
   - targetPublisherIds[]
   - targetCollectionIds[]
   - geoTarget opcional
2. Aplicar ranking en feed con score personalizado + cuota exploracion.

### Fase 3 (optimizacion)
1. A/B test de ratios 80/15/5 vs 70/20/10.
2. Personalizacion por cohortes (novatos vs avanzados).
3. Digest inteligente para bajar fatiga.

## Contratos sugeridos para evento interno

EventEnvelope:
1. eventId
2. eventType
3. sourceDomain
4. entityType
5. entityId
6. occurredAt
7. priority (P0..P3)
8. confidenceScore (0..1)
9. payload (tipado por evento)
10. dedupeKey

PostGenerationResult:
1. postId
2. systemPostId (opcional)
3. publishedAt
4. targetSummary
5. rankingSeedScore

## KPI y validacion (fase beta)

Activacion:
1. CTR de card sistema en inicio.
2. Follow/favorite rate post-evento.

Retencion:
1. D1/D7 uplift en cohortes expuestas a posts de eventos.
2. Sesiones por usuario/semana en feed.

Revenue/monetizacion indirecta:
1. Incremento de ofertas/trades originadas desde feed.
2. Incremento de conversion a planes premium por inteligencia de mercado (futuro).

Confiabilidad:
1. % eventos duplicados.
2. Latencia evento->post.
3. Error rate pipeline.

## Riesgos y mitigaciones
1. Riesgo: spam de posts automaticos.
   Mitigacion: prioridad, cooldown, digest.
2. Riesgo: contenido poco confiable.
   Mitigacion: confidenceScore + fuentes validadas + auditoria.
3. Riesgo: sobre-optimizar relevancia y matar descubrimiento.
   Mitigacion: cuota fija de exploracion global.

## Backlog ejecutable inmediato (orden sugerido)
1. Definir EventEnvelope en lib/contracts (version 1).
2. Implementar job social-event-publisher en automatics.
3. Implementar mapeo inicial de 8-12 eventos P0/P1.
4. Persistir SYSTEM_EVENT posts con dedupeKey.
5. Integrar al feed compuesto con ranking basico.
6. Medir CTR y retencion por cohortes.

## Criterio de exito de esta iniciativa
1. Feed aporta informacion accionable nueva (no redundante con Wiki).
2. Se mantiene equilibrio entre relevancia personal y descubrimiento global.
3. Aumenta interaccion y retorno sin degradar experiencia por ruido.
