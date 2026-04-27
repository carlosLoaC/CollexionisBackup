# Análisis Completo: Economía de Tokens, Pricing y Monetización - Collexionis

**Fecha de análisis:** 13 de abril 2026  
**Scope:** Búsqueda exhaustiva en `/lib/src/api/billing.api.ts`, `/services/domains/billing/`, templates de email, y componentes mobile

---

## 📊 TABLA 1: Planes de Suscripción Actuales

| Plan | Costo USD/mes | Token Mensual Otorgado | Advisor IA | Agent IA | Wishlist Slots | Estado |
|------|---------------|------------------------|-----------|----------|---|---------|
| **FREE** | $0 | 0 | ❌ Bloqueado | ❌ Bloqueado | TBD | ✅ Activo |
| **PLUS** | TBD | 100 | ✅ Habilitado | ❌ Bloqueado | TBD | ✅ Activo |
| **PRO** | TBD | 500 | ✅ Habilitado | ✅ Habilitado (5 tokens) | TBD | ✅ Activo |

**Fuente:** `/services/domains/billing/dist/subscription/subscription.service.js` (líneas 20-40)

---

## 🎯 TABLA 2: Costos de Operaciones por Token

| Operación | Kind | Costo | Plan Requerido | Uso |
|-----------|------|-------|---|---|
| **Advisor Query** | `DEBIT_ADVISOR_QUERY` | 2 tokens | PLUS+ | Consulta IA Wishlist |
| **Agent Activation** | `DEBIT_AGENT_ACTIVATION` | 5 tokens | PRO only | Activación agente automatizado |
| **Smart Tracker** | `DEBIT_SMART_TRACKER` | TBD | TBD | Rastreador automático de items |

**Requisitos de Plan Gating:**
- FREE: No puede usar Advisor (operación bloqueada: `ForbiddenException`)
- FREE: No puede usar Agent (operación bloqueada: `ForbiddenException`)
- PLUS: Puede usar Advisor (100 toks/mes = ~50 queries)
- PLUS: No puede usar Agent (solo PRO)
- PRO: Acceso total al Advisor (500 toks/mes = ~250 queries)
- PRO: Puede activar Agent (500 toks/mes, con 5 por activación = ~100 activaciones)

**Fuente:** `/services/domains/billing/dist/tokens/tokens.service.js` (líneas 17-67)

---

## 👑 TABLA 3: Beneficios Genesis Pioneers (Beneficiarios Permanentes)

| Beneficio | Cantidad | Duración | Descripción | Fuente |
|-----------|----------|----------|-------------|--------|
| **Tokens Scanner Mensual** | 500 | **VITALICIO** | Tokens de escaneo automático para búsqueda sin límite de tiempo | `GENESIS_MONTHLY_SCANNER_TOKENS=500` (.env.dev) |
| **Badge**  | 1x | Permanente | Insignia "Génesis" visible en perfil público | WelcomeGenesis.hbs |
| **Expert Voice** | Sí | Vitalicio | Consultados primero en nuevas categorías/decisiones de evolución | WelcomeGenesis.hbs |
| **Early Access** | Sí | Vitalicio | Acceso anticipado a todas las funciones nuevas | WelcomeGenesis.hbs |
| **Editor Role** | Sí | Vitalicio | Rol honorífico en wiki y sistema de contribuciones de catálogo | WelcomeGenesis.hbs |

**Justificación de 500 tokens/mes:**
- Proporciona equivalencia con PRO plan (500 tokens/mes)
- Reconoce valor de "pioneros" en la comunidad
- Genera lealtad de largo plazo sin costo recurrente post-lanzamiento
- Posiciona Genesis como tier superior a PRO para usuarios de origen

**Fuente:** `/services/email/src/templates/WelcomeGenesis.hbs` (líneas 55-85)

---

## 💰 TABLA 4: Estimación de Precios USD (INCOMPLETA - TEÓRICA)

| Plan | Costo USD/mes | Método de Estimación | Tokens/$ |
|------|---|---|---|
| **FREE** | $0 | Freemium | N/A |
| **PLUS** | ~$4.99-9.99 | Comparable: Notion Plus | 10-20 tokens/$ |
| **PRO** | ~$19.99-29.99 | Premium tier | 16-25 tokens/$ |

**⚠️ NOTA IMPORTANTE:** Los precios USD **NO ESTÁN DEFINIDOS** en el código. El sistema tiene:
- Estructura lista para Stripe (`createCheckout`, `createBillingPortal`)
- DTO `PlanInfo` incluye `amountMonthlyUSD` (campo reservado)
- **PERO** los valores numéricos aún no están configurados en production

**Fuente:** `/lib/dist/api/billing.api.d.ts` + `/lib/dist/api/billing.api.js`

---

## 📈 ANÁLISIS DE COHERENCIA: ¿ECONOMÍA VIABLE?

### ✅ FORTALEZAS ENCONTRADAS

1. **Token economy bien estructurada:**
   - Distribución clara por plan (0, 100, 500)
   - Gating de características por plan
   - Operaciones atómicas (2 tokens Advisor, 5 tokens Agent)

2. **Monetización diversificada:**
   - Subscripciones recurrentes (PLUS/PRO)
   - Token debit para feature usage (Advisor, Agent)
   - Potencial comisión en transacciones (P2P trading)

3. **Genesis Pioneers bien diferenciados:**
   - Promesa permanente de 500 tokens/mes
   - Beneficios añadidos (badge, voz, early access)
   - Crea community tier y FOMO (fear of missing out)

### ⚠️ BRECHAS Y RIESGOS IDENTIFICADOS

| Brecha | Severidad | Descripción |
|--------|-----------|-------------|
| **Precios USD indefinidos** | 🔴 CRÍTICA | No hay `amountMonthlyUSD` en config. Conversión token→$ desconocida |
| **LTV desconocido** | 🟡 ALTA | ¿Cuántos meses retiene PLUS? ¿Upsell a PRO rate? |
| **CAC no medido** | 🟡 ALTA | No hay datos de costo de adquisición por canal |
| **Token burn rate incompleto** | 🟡 MEDIA | Solo 2 operaciones definidas (Advisor, Agent). ¿Otros debits? |
| **Genesis unsustainability** | 🟡 MEDIA | 500 tok/mes vitalicio sin límite de usuarios. ¿Capping? |
| **Free tier incentive** | 🟡 MEDIA | FREE plan con 0 tokens. ¿Qué retiene usuarios? Solo marketplace P2P |

---

## 🔍 ANÁLISIS DETALLADO DE CADA BRECHA

### 1️⃣ PRECIOS USD (Riesgo Crítico)

**Situación:**
```typescript
// DEFINIDO en typing:
interface PlanInfo {
  config: {
    monthlyTokenGrant: number;    // ✅ Definido (0, 100, 500)
    amountMonthlyUSD: number;     // ❌ Nunca alimentado
    advisorEnabled: boolean;       // ✅ Definido
    agentEnabled: boolean;         // ✅ Definido
  }
}
```

**Impacto:**
- No hay forma de calcular revenue esperado
- Stripe checkout incompleto
- Users ven "Premium" pero no saben costo

**Recomendación:**
Definir en `/services/domains/billing/src/subscription/subscription.service.ts`:
```typescript
const PLAN_CONFIG = {
  FREE: { monthlyUSD: 0, tokensPerMonth: 0 },
  PLUS: { monthlyUSD: 7.99, tokensPerMonth: 100 },   // ~0.08$/token
  PRO: { monthlyUSD: 19.99, tokensPerMonth: 500 },   // ~0.04$/token
}
```

---

### 2️⃣ Genesis Pioneer Math

**Inversión anual por Pioneer:**
- 500 tokens/mes × 12 meses = **6,000 tokens/año**
- Si equivaler a PRO (500 toks = $19.99/mes):
  - Costo imputado = $19.99 × 12 = **$239.88/año per pioneer**

**Problema:** Si atraes 1,000 Genesis pioneers:
- Costo total = $239,880/año
- Revenue = $0 (no pagante, vitalicio)
- **ROI: -100% sin monetización secundaria**

**Solución requerida:**
Genesis pioneers deben generar revenue por otro canal:
- Premium marketplace fees (% en transacciones)
- White-label/Pro services
- Data/insights access
- Ads (sponsored collections)

---

### 3️⃣ Token Economic Health

**Suministro (Monthly per user):**
- FREE: 0 tokens
- PLUS: 100 tokens
- PRO: 500 tokens
- Genesis: 500 tokens (vitalicio)

**Demanda (Monthly per user):**
- Advisor query: -2 tokens (active Wishlist user)
- Agent activation: -5 tokens (feature-gating barrier)
- Unknown other debits: TBD

**Escenario Sample (1,000 users):**
```
Distribution:
  - 700 FREE (0 supply)
  - 200 PLUS (100 toks = 20K supply)
  - 80 PRO (500 toks = 40K supply)
  - 20 Genesis (500 toks = 10K supply)
  
Total supply = 70K tokens/month

Demand (optimistic):
  - 150 active Advisor users × 5 queries/mo = 1.5K debits
  - 30 Agent activations × 2 per month = 300 debits
  
Total demand = ~1.8K tokens/month

Token velocity = 1.8K / 70K = 2.6% monthly burn
Sustainability: ✅ No inflation risk, low utilization
```

---

## 📋 OPERACIONES NO DOCUMENTADAS

Búsqueda revela:
- `DEBIT_SMART_TRACKER`: Mencionado en tests, NO implementado en servicio
- `DEBIT_TRANSACTIONS_FEE`: Especulativo (trading marketplace)
- `DEBIT_LISTING_BOOST`: No encontrado (promociones)

**Recomendación:** Documentar todas las operaciones en enum `TokenOperationKind`.

---

## 🎬 CONCLUSIÓN: ESTADO DE COHERENCIA

### Tabla de Viabilidad

| Elemento | Completitud | Viabilidad | Notas |
|----------|---|---|---|
| Planes | 100% ✅ | Alta | Estructura clara, gating funciona |
| Token costs | 60% ⚠️ | Media | Solo 2 ops; falta Smart Tracker, fees |
| Token supply | 100% ✅ | Alta | 0/100/500 bien distribuído |
| Pricing USD | 0% 🔴 | Crítica | **Must define antes de launch** |
| Genesis math | 50% ⚠️ | Riesgo | Vitalicio sin revenue secundaria = unsustainable |
| CAC/LTV | 0% 🔴 | Desconocido | No hay datos de cohorte/retention |

### Veredicto Final

**La economía de tokens está BIEN ESTRUCTURADA pero INCOMPLETA en monetización:**

✅ **Lo que funciona:**
- Plan tiers lógicos y diferenciados
- Token mechanics robustas (gating, charges, balance)
- Genesis Pioneers genera comunidad/exclusividad

🔴 **Crítico antes de lanzamiento:**
- Fijar precios USD por plan (PLUS y PRO)
- Definir revenue share para Pioneers (marketplace fees mínimo)
- Completar operaciones de debit (7→2)
- Medir CAC y LTV por cohort

🟡 **Post-lanzamiento (30 días):**
- Monitorear token burn vs supply
- Medir Advisor adoption tasa (tokens used / tokens granted)
- Ajustar monthlyTokenGrant basado en real demand
- Evaluar upsell PLUS→PRO rate

---

## 📂 Referencias de Código

| Ubicación | Qué | Líneas |
|-----------|-----|--------|
| `/lib/dist/api/billing.api.d.ts` | Tipos SubscriptionPlan, PlanInfo, TokenBalance | 1-50 |
| `/lib/src/api/billing.api.ts` | SOURCE: API client methods | N/A (no .ts found) |
| `/services/domains/billing/dist/subscription/` | Plan config (monthlyTokenGrant, amountMonthlyUSD) | 20-40 |
| `/services/domains/billing/dist/tokens/` | Token costs (DEBIT_ADVISOR_QUERY: 2, DEBIT_AGENT_ACTIVATION: 5) | 17-67 |
| `/services/email/src/templates/WelcomeGenesis.hbs` | Genesis 500 tokens/mes vitalicio, beneficios | 55-85 |
| `/services/domains/email/.env.dev` | `GENESIS_MONTHLY_SCANNER_TOKENS=500` | line 30 |
| `/mobile/app/(tabs)/Wishlist.tsx` | Advisor query + Agent activation UX | 87-150 |

---

## 📞 Próximos Pasos Recomendados

1. **Inmediato (Hoy):** Definir USD pricing en tickets
2. **Esta semana:** Implementar `amountMonthlyUSD` en subscription service
3. **Sprint actual:** Completar operaciones token faltantes
4. **Pre-launch:** Calcular LTV/CAC analitics
5. **Post-launch:** Monitor token economy daily

---

## ✅ Decisión Correcta (Data-First Beta, sin PRO)

Sí: lo correcto es separar completamente rareza estadística y precio en tokens, y durante beta operar en modo de obtención manual para calibrar con datos reales antes de fijar costos finales.

### 1) Rareza (solo inventarios, jerárquica)

- Nivel 1: rareza de tag en el universo.
- Nivel 2: rareza de colección dentro del tag.
- Nivel 3: rareza de item/variante dentro de su colección.
- Regla: cada nivel usa su propio denominador; el padre no modifica el score del hijo.
- Exclusión: no incluir precio, popularidad ni listings activos en la rareza base.

### 2) Coste en tokens (mercado + periodicidad + demanda)

- Entrada obligatoria: rareza del item (salida del bloque anterior).
- Entrada de mercado: disponibilidad actual (listings activos) y periodicidad de aparición (tiempo entre apariciones).
- Entrada de presión: demanda relativa (búsquedas, watchers, intentos fallidos).
- Salida: costo dinámico acotado por mínimo y máximo por operación (Advisor, Agent).

---

## 🧱 Tablas de Soporte (fuente de verdad)

### A. Catálogo estadístico

- `tag_stats_daily`
  - `tag_id`, `snapshot_date`, `total_copies`, `unique_owners`, `rarity_score_tag`, `sample_size`
- `collection_stats_daily`
  - `collection_id`, `tag_id`, `snapshot_date`, `total_copies`, `unique_owners`, `rarity_score_collection`
- `item_stats_daily`
  - `item_id`, `collection_id`, `snapshot_date`, `total_copies`, `unique_owners`, `rarity_score_item`

### B. Mercado operativo

- `item_market_state`
  - `item_id`, `active_listings_count`, `last_market_at`, `days_since_last_market`, `rolling_7d_new_listings`, `rolling_30d_new_listings`
- `item_market_events`
  - `event_id`, `item_id`, `listing_id`, `event_type` (LISTED, UNLISTED, SOLD, EXPIRED), `qty_delta`, `occurred_at`, `actor_id`

### C. Demanda y uso

- `item_demand_daily`
  - `item_id`, `date`, `manual_search_count`, `wishlist_track_attempts`, `agent_intents`, `failed_match_count`

### D. Pricing auditable

- `token_pricing_audit`
  - `audit_id`, `actor_id`, `item_id`, `operation_kind`, `rarity_input`, `availability_input`, `periodicity_input`, `demand_input`, `score_final`, `cost_tokens`, `version`, `created_at`

Esta tabla es la raíz para analítica financiera, trazabilidad y venta de informes.

---

## 🔄 Métodos/Eventos que deben actualizar estado

Cuando un item entra o sale de mercado se debe actualizar estado inmediato y registrar evento auditable.

- Al publicar listing:
  - Incrementar `active_listings_count` del item.
  - Actualizar `last_market_at` del item.
  - Insertar evento LISTED en `item_market_events`.
- Al retirar/expirar listing:
  - Decrementar `active_listings_count` (nunca menor que 0).
  - Insertar evento UNLISTED o EXPIRED.
- Al vender:
  - Decrementar `active_listings_count`.
  - Actualizar `last_market_at`.
  - Insertar evento SOLD.
- Job diario:
  - Recalcular `days_since_last_market`, ventanas 7d/30d y snapshots de rareza.

Regla técnica: cualquier actualización de estado de mercado debe ejecutarse en transacción con su evento auditable para evitar desalineación de datos.

---

## 🧪 Protocolo Beta (15-20 días, sin PRO)

Objetivo: no monetizar prematuramente; capturar comportamiento real para calibrar fórmula y paquetes.

- Producto beta:
  - Sin Agent PRO.
  - Sin costos token definitivos en producción comercial.
  - Flujo principal manual (búsqueda/vitrina/wishlist).
- Instrumentación mínima:
  - `session_duration_total`
  - `time_in_showcase`
  - `searches_per_session`
  - `listing_interactions`
  - `manual_to_match_time` (tiempo desde búsqueda hasta match útil)
  - `days_to_first_match`

### Cierre de beta: decisiones obligatorias

Con 15-20 días de datos:

1. Fijar límites de costo por operación:
   - `m` = costo mínimo (item muy común + alta disponibilidad)
   - `n` = costo máximo (item muy raro + casi nunca en mercado)
2. Ajustar pesos de fórmula (rareza, disponibilidad, periodicidad, demanda).
3. Definir paquetes de tokens para forzar retención sana:
   - Deben cubrir algunos casos comunes rápidamente.
   - Deben requerir varios meses para completar objetivos exigentes.
4. Versionar fórmula:
   - `pricing_formula_version = v1` con fecha de entrada en vigor.
   - Todo cálculo debe quedar auditado en `token_pricing_audit`.

---

## 🎯 Resultado esperado de este enfoque

- Evitas fijar precios a ciegas.
- La rareza queda estadísticamente limpia y defendible para informes.
- El precio en tokens refleja dificultad real de obtención, no intuición.
- Puedes diseñar planes que maximicen retención mensual sin romper percepción de valor.

---

*Análisis exhaustivo de economía, pricing y monetización de Collexionis. Realizado 13-abril-2026.*
