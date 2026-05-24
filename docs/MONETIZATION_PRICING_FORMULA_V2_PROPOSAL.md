# Propuesta: Fórmula de Precios Advisor / Agent (v2)

> Estado: **PROPUESTA** — no aplicar hasta validación explícita del fundador.
> Documento vinculante para Plan Maestro 2026 §3.4 (Monetización progresiva).

## 1. Principios no negociables

1. **Justicia sobre avaricia.** El cobro nunca debe superar un porcentaje pequeño del valor de mercado del ítem que se vigila. El nombre Collexionis debe leerse como "honesto", no "explotador".
2. **Equidad (no pay-to-win).** Un PRO con presupuesto grande no debe poder vaciar el álbum más rápido que un pionero atento; la economía se calibra para que la *atención* y la *suerte* sigan importando.
3. **Sostenibilidad free tier.** Los pioneros gratis (500 tokens/mes vitalicios) deben poder usar la plataforma para colecciones reales **sin** poder completarlas en 2-3 meses con sólo el grant.
4. **Auditable.** Cada cobro escribe `EconomyTokenLedger` con todos los inputs para recalcular si la fórmula cambia.
5. **Plan Maestro 2026 §3.4.** Stripe + tokens internos. El objetivo es 10M COP acumulados en 2026.

## 2. Inputs de la fórmula

| Input | Símbolo | Fuente | Significado |
|---|---|---|---|
| Rareza mundial | `rarityScore` | `inventory.ItemWorldCount` | `log10(max(worldCount,1))`. Menor ⇒ más raro ⇒ más caro. |
| Disponibilidad mercado | `supplyRatio` | `inventory.UserItemDuplicates` | `repetidos/coleccionistas_activos` ∈ [0,1]. Más alto ⇒ más oferta ⇒ más barato. |
| Frecuencia mercado | `visibilityRatio` | `marketplace.Listing.lastSeenAt` | `exp(-días/30)` ∈ (0,1]. Más reciente ⇒ más barato. |
| **Valor mercado** (NUEVO) | `marketValueUsd` | `marketplace.median(salePriceUsd, 90d)` | Mediana de precio de venta reciente en USD. Aplica como **techo justo**. |
| Acción | `action` | runtime | `advisor` (1×) o `agent` (3× por intensidad de matching). |

## 3. Fórmula propuesta (v2.0.0)

```
scarcityMult = clamp(
  1 + (1 - supplyRatio) × (1 - visibilityRatio) × (1/max(rarityScore,1)),
  1.0, 6.0
)

baseCostUsd_v2     = 0.005            # +5× vs v1, para densificar el precio del token
marketFriction     = 1.1
margin             = 3.0
actionMultiplier   = advisor: 1.0  |  agent: 3.0

scarcityCostUsd   = baseCostUsd_v2 × scarcityMult × marketFriction × margin × actionMultiplier

# Cap por valor de mercado (NUEVO — principio de justicia)
advisorCapPct     = 0.10   # advisor nunca cobra más del 10% del valor de mercado
agentCapPct       = 0.30   # agent nunca cobra más del 30% del valor de mercado
capPct            = advisor ? advisorCapPct : agentCapPct
capUsd            = marketValueUsd × capPct
finalCostUsd      = min(scarcityCostUsd, capUsd)   # si no hay marketValue ⇒ sólo scarcityCost

aiTokenValueUsd   = 0.005             # +5× vs v1
tokensConsumed    = max(1, round(finalCostUsd / aiTokenValueUsd))
```

Resultado tokenizado:

| Tipo de ítem (ejemplo) | `marketValueUsd` | scarcityMult | scarcityCost (advisor) | scarcityCost (agent) | Cap advisor (10%) | Cap agent (30%) | **Cobro advisor** | **Cobro agent** |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| Lámina común Mundial | 0.10 | 1.01 | 0.0167 | 0.050 | 0.010 | 0.030 | **2 tk** | **6 tk** |
| Lámina semi-rara | 1.50 | 1.50 | 0.025 | 0.074 | 0.150 | 0.450 | **5 tk** | **15 tk** |
| Lámina rara (legend) | 8.00 | 3.20 | 0.053 | 0.158 | 0.800 | 2.400 | **11 tk** | **32 tk** |
| Lámina oro (ultra) | 60.00 | 5.50 | 0.091 | 0.272 | 6.000 | 18.000 | **18 tk** | **54 tk** |
| Carta TCG legendaria | 200.00 | 4.20 | 0.069 | 0.208 | 20.000 | 60.000 | **14 tk** | **42 tk** |
| Ítem barato sin valor (USD 0.02) | 0.02 | 1.01 | 0.0167 | 0.050 | 0.002 | 0.006 | **1 tk (floor)** | **1 tk (cap fuerza)** |

> El cap protege al coleccionista en los dos extremos: ítems baratos ⇒ cobramos centavos; ítems muy raros ⇒ scarcity domina pero cap evita confiscación.

## 4. Plan de grants (alineado a la solicitud)

| Plan | Grant mensual | Notas |
|---|---:|---|
| FREE | 0 | Sin grant; necesita upgrade o achievement. |
| **FREE + Pionero** (achievement vitalicio) | **500 tokens/mes** | Garantía a primeros 5 000 registros. No es plan: es `AchievementUnlock`. |
| PLUS | **1 000 tokens/mes** | Suscripción de entrada. |
| PRO | **1 500 tokens/mes** | + ad-free + market priority. |

### Simulación de consumo para pionero (500 tk/mes)

- 500 / 2 tk = **~250 advisors** simultáneos sobre láminas comunes Mundial — domina al coleccionista promedio.
- 500 / 6 tk = **~83 agents** sobre comunes (poco realista: usaría todo el grant en 1 colección).
- Mix realista: 100 advisors comunes (200 tk) + 20 agents comunes (120 tk) + 5 agents raros (160 tk) = **480 tk/mes** ⇒ cabe.
- Llenar un álbum Panini Mundial (~670 láminas) con sólo agent ⇒ requiere mantener ~80 agents/mes × ~17 meses. **No es feasible "gratis"** ⇒ se protege el negocio del marketplace y el upgrade a PRO.

### Sostenibilidad económica (chequeo del Plan 2026)

- Render free + base: ~USD 0/mes (free tier).
- Si llegamos a 5 000 pioneros activos: tokens emitidos = 2.5M tk/mes = USD 12.5k/mes de valor accounting.
- Pero los tokens **no son cash**: representan derecho de uso de matching. El costo real para Collexionis = USD ~50/mes en infraestructura (1 paid plan) si el matching es eficiente.
- Margen de seguridad: 250× sobre costo de infraestructura ⇒ presión financiera viene de **conversión a PLUS/PRO + comisiones marketplace**, no de tokens.

## 5. Cambios técnicos requeridos

### 5.1 `services/domains/billing/policies/token-pricing.v2.json` (nuevo)

- Bump `version` → `2.0.0`.
- `unit.aiTokenValueUsd`: `0.001` → `0.005`.
- `inputs.base_infra_cost_usd.defaultUsd`: `0.002` → `0.005`.
- Añadir `inputs.market_value_usd: { description, source: "marketplace.SalePriceMedian90d" }`.
- Añadir `multipliers.marketValueCap`: `{ advisorPct: 0.10, agentPct: 0.30, description }`.
- Añadir `multipliers.actionIntensity`: `{ advisor: 1.0, agent: 3.0 }`.
- `multipliers.scarcityBounds.max`: `5.0` → `6.0`.
- `entitlements`:
  - `FREE`: `aiTokensMonthly: 0`, `aiTokensGrantOnJoin: 0`.
  - `PIONEER_ACHIEVEMENT` (nuevo bloque, no es plan): `aiTokensMonthly: 500`.
  - `PLUS`: `aiTokensMonthly: 1000`.
  - `PRO`: `aiTokensMonthly: 1500`.

### 5.2 `services/domains/billing/src/economy/scarcity-calculator.ts`

- Extender `ScarcityInputs` con `marketValueUsd?: number` y `actionType: 'advisor' | 'agent'`.
- `computeTokenCost` aplica `actionIntensity` y luego `min(scarcityCost, marketValueCap)`.
- Persistir en `PricingBreakdown` los nuevos campos `actionIntensityMultiplier`, `marketValueCapUsd`, `marketValueUsd`.

### 5.3 `services/domains/billing/src/billing.service.ts`

- `getPlanConfig('FREE').monthlyTokenGrant`: `0` → `0` (el grant viaja por `AchievementUnlock PIONEER`).
- `getPlanConfig('PLUS').monthlyTokenGrant`: actual → `1000`.
- `getPlanConfig('PRO').monthlyTokenGrant`: actual → `1500`.
- Añadir `applyPioneerGrant(actorId)` que corre con cron mensual sobre los `AchievementUnlock { code:'PIONEER' }` y emite 500 tk/mes.

### 5.4 `scripts/monetization-seed-system-settings.mjs`

- `tokens.aiTokenValueUsd` = `0.005`.
- `tokens.price_table` = `{ advisor_watch_monthly: 2, agent_watch_monthly: 6 }` (valores **piso** para items sin marketValue).
- `tokens.plan_monthly_allowance` = `{ FREE: 0, PIONEER_ACHIEVEMENT: 500, PLUS: 1000, PRO: 1500 }`.

### 5.5 Mobile (`mobile/utils/wishlist-token-gate.ts`)

- Hoy hardcodea `ADVISOR_TOKEN_COST=2`, `AGENT_TOKEN_COST=6` (después de esta v2 quedan como **floor** mostrado en UI).
- Cuando exista endpoint `billingApi.previewWishlistCost({ itemId, action })`, reemplazar constantes por preview real para que el chip "🪙 X" refleje el cobro exacto.

## 6. Migración y rollout

- Crear `v2` sin eliminar `v1`. Toda nueva activación apunta a `v2`. Subscriptions abiertas siguen con `v1` hasta que el usuario renueve o se cambie de plan.
- 14 días de notificación en `/legal/economy` antes de `effectiveDate`.
- Telemetría obligatoria en `PaymentFunnelEvent`: `policyVersion`, `marketValueUsdAtChargeTime`, `appliedCap`.

## 7. Gate de decisión (Plan Maestro 2026)

Antes de implementar esta v2, validar explícitamente con el fundador:

1. ✅ **¿Qué KPI mueve?** Retención (los pioneros perciben justicia → no churnean) + Ingresos (PLUS/PRO tienen valor real porque 1.5-2× tokens).
2. ✅ **¿Protege equidad?** Sí: cap por marketValue impide pay-to-win; pioneros tienen 500 tk vitalicio.
3. ✅ **¿Costo incremental?** Marginal: requiere `marketplace.SalePriceMedian90d` (probablemente ya calculado por scarcity).
4. ✅ **¿Latencia/cold start?** `getTokenBalance` + `previewWishlistCost` son lecturas indexadas; cache 60s ya implementado.
5. **Impacto 7d/30d:**
   - 7d: instrumentar telemetría, sin cambio funcional para usuarios.
   - 30d: rollout v2 a nuevos usuarios; medir activación advisor/agent vs v1.

## 8. Preguntas abiertas para el fundador

1. **¿Mantenemos `aiTokenValueUsd = 0.005` o lo subimos a `0.01`?** (Subir = tokens valen más, grants se sienten más generosos al traducir a USD pero pagas menos cosas → afecta percepción).
2. **¿Cap advisor=10% / agent=30%, o más conservador 5% / 20%?** Más bajo = más justo, menos ingreso por matching.
3. **¿PLUS recibe 1 000 o 1 200 tk/mes?** Si PRO=1 500 y PLUS=1 000, el ratio es 1.5× — pequeño. Considerar 800/1 600.
4. **¿Agent intensity 3× o 4×?** Más alto castiga abuso pero puede sentirse caro.

---

### Apéndice A — Llamada exacta a `computeTokenCost` (post v2)

```ts
const { tokensConsumed } = computeTokenCost(
  {
    rarityScore: Math.log10(worldCount || 1),
    supplyRatio: duplicates / activeCollectors,
    visibilityRatio: Math.exp(-daysSinceLastListed / 30),
    marketValueUsd: salePriceMedian90dUsd, // NUEVO
    actionType: 'agent',                   // NUEVO
  },
  getTokenPricingPolicy(),                 // v2
);
```
