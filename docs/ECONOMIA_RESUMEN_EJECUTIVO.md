# Resumen Ejecutivo: Economía de Tokens & Monetización Collexionis

## 🎯 Quick Reference Tables

### PLANES ACTUALES
```
┌─────────┬──────────────┬────────────────┬──────────┬────────┐
│ Plan    │ Costo USD    │ Tokens/Mes     │ Advisor  │ Agent  │
├─────────┼──────────────┼────────────────┼──────────┼────────┤
│ FREE    │ $0           │ 0              │ ❌       │ ❌     │
│ PLUS    │ TBD*         │ 100            │ ✅       │ ❌     │
│ PRO     │ TBD*         │ 500            │ ✅       │ ✅     │
└─────────┴──────────────┴────────────────┴──────────┴────────┘
*CRÍTICO: Precios USD aún no definidos en código
```

### COSTOS DE OPERACIONES
```
┌──────────────────────┬───────┬─────────────┐
│ Operación            │ Costo │ Plan Mínimo  │
├──────────────────────┼───────┼─────────────┤
│ Advisor Query        │ 2 🔴  │ PLUS        │
│ Agent Activation     │ 5 🔴  │ PRO only    │
└──────────────────────┴───────┴─────────────┘
🔴 = Critical path for monetization
```

### GENESIS PIONEERS (Vitalicio)
```
┌─────────────────────────────┬─────────────┐
│ Beneficio                   │ Valor       │
├─────────────────────────────┼─────────────┤
│ Tokens Scanner/Mes          │ 500 (∞)     │
│ Badge Permanente            │ Sí          │
│ Expert Voice (Decisions)    │ Sí          │
│ Early Access (Features)     │ Sí          │
│ Editor Role (Wiki)          │ Sí          │
└─────────────────────────────┴─────────────┘
COSTO ANUAL POR PIONEER: ~$240 (sin revenue)
```

---

## 🚨 BRECHAS CRÍTICAS IDENTIFICADAS

| # | Brecha | Severidad | Impacto | Fix |
|---|--------|-----------|---------|-----|
| 1 | Precios USD indefinidos | 🔴 CRÍTICA | No revenue calculable | Definir USD/plan en config |
| 2 | Genesis sin monetización | 🟡 ALTA | Unsustainable -$240/yr per user | Agregar marketplace fees |
| 3 | Solo 2 token operations | 🟡 ALTA | Incomplete economic model | Completar 7 operaciones |
| 4 | CAC/LTV desconocidos | 🟡 MEDIA | No ROI visibility | Instrument analytics dentro de 30d |
| 5 | Free plan no retiene | 🟡 MEDIA | ¿Churn a 0? o P2P marketplace | Medir D1/D7 retention |

---

## 💡 TOKENS EN NÚMEROS

### Supply vs Demand (Escenario 10K usuarios)

**Supply (Tokens otorgados/mes):**
- 7,000 FREE × 0     = 0
- 2,000 PLUS × 100   = 200K
- 900 PRO × 500      = 450K
- 100 Genesis × 500  = 50K
- **TOTAL = 700K tokens/mes**

**Demand (Tokens consumidos/mes):**
- 400 Advisor users × 5 queries = 2.0K
- 50 Agent activations × 2 = 250
- **TOTAL ≈ 2.2K tokens/mes**

**Análisis:**
- Token utilization = 0.31% (MUY BAJO = oportunidad)
- Runway = 318 meses sin rebalance (tokens no inflacionan)
- ⚠️ Implicación: Advisor/Agent **no es core retention driver**

---

## 📊 ESTADO DE MONETIZACIÓN

### Ingresos Teóricos (por 1,000 usuarios)

**Escenario A: PLUS=$7.99, PRO=$19.99**
```
PLUS subs:    200 × $7.99 × 12 = $19,176/yr
PRO subs:     80 × $19.99 × 12 = $19,190/yr
Token debit:  ~2K/mes × ¿$/token? = ???
Genesis:      20 × $0 × 12       = $0/yr
────────────────────────────────────────────
TOTAL (SIN FEE MONETIZACIÓN) ≈ $38K/yr
```

**Escenario B: + Marketplace Fees (2%)**
```
Assumption: $5M trading volume/yr
Fee revenue: 5M × 0.02 = $100K/yr
────────────────────────────────────────────
TOTAL (CON FEES) ≈ $138K/yr
```

**Viabilidad:** 
- Sin fees: 🔴 No viable ($38K << CAC + COGS)
- Con 2% fees: 🟡 Necesita <$10 CAC y <50% COGS
- Con 5% fees: 🟢 Pos ible con unit economics correctos

---

## 🔐 PLAN GATING (¿RESPALDADO?)

Código encontrado que **valida plan requerido para operaciones:**

```typescript
// ✅ DEBIT_ADVISOR_QUERY requiere PLUS+
if (currentPlan === 'FREE') {
  Alert.alert('Advisor requiere plan PLUS o PRO');
}

// ✅ DEBIT_AGENT_ACTIVATION requiere PRO
if (subscriptionPlan !== 'PRO') {
  throw ForbiddenException('Agent requiere PRO');
}
```

**Estado:** Gating correctamente implementado en mobile (Wishlist.tsx)
**Riesgo:** ¿Se aplica igual en Web y API?

---

## 📌 CHECKLIST PRE-LANZAMIENTO

- [ ] **USD Pricing:** Definir PLUS y PRO en `/services/domains/billing/`
- [ ] **amountMonthlyUSD:** Conectar field en PlanInfo config
- [ ] **Token Operations:** Completar 7 tipos de operación (hoy solo 2)
- [ ] **Genesis Revenue:** Diseñar fee mechanism para Pioneers
- [ ] **Stripe Integration:** Verificar checkout con USD definido
- [ ] **Analytics Hooks:** Agregar token tracking en Supabase
- [ ] **Pricing Page:** Crear /pricing con planes y USD visible
- [ ] **E2E Testing:** Verificar PLUS subscribe → Advisor works → Agent denied
- [ ] **Free Trial:** ¿Ofrecer 7d gratis de PLUS para onboarding?
- [ ] **Refund Policy:** Definir para suscripciones Stripe

---

## 📖 DOCUMENTACIÓN UBICACIÓN

| Archivo | Contenido |
|---------|-----------|
| `/lib/dist/api/billing.api.d.ts` | Types: SubscriptionPlan, PlanInfo |
| `/services/domains/billing/dist/subscription/` | Plan config (100, 500 tokens) |
| `/services/domains/billing/dist/tokens/` | Token costs (2, 5) y gating logic |
| `/services/email/src/templates/WelcomeGenesis.hbs` | Genesis benefits description |
| `/mobile/app/(tabs)/Wishlist.tsx` | Advisor/Agent UX with gating |
| `/lib/src/enums/` | EmailType.WELCOME_GENESIS |

---

## 🎓 REFLEXIÓN FINAL

**Economía está:**
- ✅ Estructuralmente sobria (plans, gating, costs defined)
- ❌ Monetariamente incompleta (0$ pricing, 1 revenue stream)
- ⚠️ Validación pendiente (CAC unknowable, LTV unknown)

**Para launch de beta:**
1. **Mínimo:** Fijar precios USD
2. **Ideal:** Agregar marketplace fees (si trading es core)
3. **Robusto:** Completar token operations + analytics

**Pregunta clave:** ¿Es trading (P2P offers) el 80% del engagement, o es Advisor/Agent?
- Si trading: Fees MUST come before launch
- Si Advisor/Agent: Token-based pricing es suficiente, pero pricing USD debe estar

---

*Resumen ejecutivo consolidado, 13-abril-2026*
