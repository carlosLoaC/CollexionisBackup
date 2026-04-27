# Microservices Rigor Checklist (0-Tolerance)

Fecha base: 2026-04-13

## Criterio de cierre por servicio (Ingeniero Nazi: 0-Tolerancia)

### Fundamentales
- [ ] Build local limpio (`pnpm build`)
- [ ] Dev local estable (`pnpm dev` + health endpoint)
- [ ] Contratos y exports alineados (sin imports privados o no exportados)
- [ ] Seguridad base (auth, rate-limit, headers, env hardening)
- [ ] Scripts homogéneos (build/dev/prod/start con mismo patron)
- [ ] Pruebas minimas verdes (unit/e2e criticas)
- [ ] Checklist de produccion completado (sin warnings bloqueantes)

### Observabilidad & Recolección Exhaustiva de Datos (Auditoría & Market Analysis)
- [ ] **Audit Logging**: Toda operación crítica (CREATE, UPDATE, DELETE, AUTH) escrita en tabla de auditoría con: timestamp, usuario, acción, recurso, cambio anterior→nuevo, IP, user-agent
- [ ] **Endpoints de Datos**: Cada recurso expone `/data/export` o similar para investigación/análisis (respetando permisos)
- [ ] **Columnas de Auditoría en BD**: Todas las entidades tienen `createdAt`, `createdBy`, `updatedAt`, `updatedBy`, `deletedAt`, `deletedBy`
- [ ] **Event Stream**: Eventos clave publicados (user.signup, collection.added, trade.completed, etc.) para análisis histórico
- [ ] **Metrics Endpoints**: `/api/metrics` con contadores: users activos, operaciones por hora, latencies, tasas de error, conversión
- [ ] **Logs Estructurados**: Winston/Bunyan con correlation IDs, request IDs, contexto completo (user, tenant, feature flags)
- [ ] **Data Retention Policy**: Definida (auditoría: 2 años, logs: 90 días, soft-deletes: archivado)
- [ ] **Privacy & Compliance**: GDPR compliance (derecho al olvido), anonimización de PII en logs públicos, encriptación en tránsito

## Estado global actual

### Registro de avance (cierre por micro)

- [x] auth - GO - 2026-04-18
- [x] storage - GO - 2026-04-18
- [x] email - GO - 2026-04-18
- [x] profile - GO - 2026-04-18
- [x] wiki - GO - 2026-04-18
- [x] search - GO - 2026-04-18
- [x] governance - GO - 2026-04-18
- [x] trading - GO - 2026-04-18
- [x] social - GO - 2026-04-18
- [x] content - GO - 2026-04-18
- [x] automatics - GO - 2026-04-18
- [x] inventory - GO - 2026-04-18
- [x] notifications - GO - 2026-04-18
- [x] billing - GO - 2026-04-18
- [x] ads - GO - 2026-04-18

- [x] auth: build y dev OK
- [x] storage: build y dev OK (servicio mas simple por diseño, sin Prisma)
- [x] email: build y dev OK (queda 1 warning no bloqueante de lint)
- [x] profile: build OK
- [x] wiki: dev OK
- [x] governance: build y dev OK
- [x] search: build y dev OK
- [x] trading: build y dev OK
- [x] social: build y dev OK (warning esperado: Upstash no configurado en local)
- [x] content: build y dev OK
- [x] automatics: build y dev OK
- [x] inventory: build y dev OK
- [x] notifications: build y dev OK
- [x] billing: build y dev OK
- [x] ads: build y dev OK

## Backlog de refactor por microservicio

## auth (🔧 WEEK 1-3 COMPREHENSIVE PRODUCTION HARDENING INICIADA)

### Semana 1: Critical Compliance Fixes (GDPR/CCPA)
- [x] Password Validator: min 8 chars, complexity enforced via `@Matches` on all sign-up/reset DTOs (HaveIBeenPwned deferred — post-beta)
- [ ] Consent Table & Flow: Terms/Privacy acceptance tracking  
- [ ] IP Anonymization: Hash IPs + truncate user-agent in AuditLog
- [ ] Deletion Audit Trail: Log account deletion requests with grace period

### Semana 2: Data Accessibility & Abuse Prevention
- [ ] GDPR Data Export Endpoint: GET /auth/export/data + /download
- [ ] Login Attempt Tracking: Per-email/IP with lockout after 10 failures
- [ ] Event Stream Publishing: Auth events to Kafka for market analysis
- [ ] Deletion Grace Period: 30-day window with email cancellation link

### Semana 3: Enterprise Polish
- [ ] Enhanced Audit Logging: Add severity, reason, result, error_code columns
- [ ] Breach Notification Procedure: Compliance event table + admin endpoints
- [ ] Admin Compliance Endpoints: Export users, deleted logs, consent violations
- [ ] Explicit JWT Configuration: Override defaults, document TTLs

## storage
- [x] Fase inicial completada
- [x] Rectificacion de estandares finales (gate test/build validado 2026-04-18)
- [ ] Validar decision arquitectonica de simplicidad contra patron comun

## email
- [x] Fase inicial completada
- [x] Rectificacion de estandares finales (gate test/build validado 2026-04-18)
- [ ] Eliminar warning residual de lint en tipos

## profile
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## wiki
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## governance
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## search
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## inventory
- [x] Resolver bloqueo de import/export en `@collexionis/lib/utils`
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## trading
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## social
- [ ] Validar configuracion local de Upstash para quitar warning
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## notifications
- [x] Resolver bloqueo de import/export en `@collexionis/lib/utils`
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## content
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## automatics
- [x] Analisis
- [x] Extraccion de componentes
- [x] Refactor
- [x] Alineacion final

## billing
- [x] Montaje base robusto del microservicio
- [x] Endpoints de planes/quote y comisión interna con auth de servicio
- [x] Middleware de seguridad, audit logging y rate-limit
- [x] Pruebas mínimas de controlador/servicio/seguridad en verde

## ads
- [x] Montaje base robusto del microservicio
- [x] Endpoints de preview/eventos/performance con auth interna para conversiones
- [x] Middleware de seguridad, audit logging y rate-limit
- [x] Pruebas mínimas de controlador/servicio/seguridad en verde

## Bloqueadores prioritarios identificados

- [x] ✅ `inventory` y `notifications` importan `@collexionis/lib/utils` - **RESUELTO** (agregada exportación `./utils` a lib/package.json, compilación verificada)
- [x] `billing` y `ads` montados y validados con baseline robusto (logs, seguridad, métricas, rate-limit, endpoints de dominio).

## Orden recomendado de ejecucion

- [ ] 1) Cerrar bloqueador compartido de `@collexionis/lib/utils` (inventory + notifications)
- [ ] 2) Rectificacion final de auth, storage y email CON criterios de Ingeniero Nazi (auditoría exhaustiva, data endpoints, schema)
- [ ] 3) Pasada completa por profile, wiki, governance, search, trading, social, content, automatics, inventory y notifications APLICANDO recolección exhaustiva
- [x] 4) billing y ads montados con arquitectura robusta alineada a los 13 servicios
