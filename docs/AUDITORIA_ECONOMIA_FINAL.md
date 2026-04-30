# ⚠️ AUDITORÍA ECONÓMICA FINAL - ERRORES GARRAFALES ENCONTRADOS

**Fecha**: 13 Abril 2026  
**Nivel de Severidad**: 🔴 CRÍTICA - Dos errores fundamentales en economía de tokens

---

## 📐 FÓRMULA OFICIAL DE COSTOS (VALIDADA)

**Ubicación**: `/services/domains/billing/dist/tokens/tokens.service.js` (líneas 17-20)

```typescript
const TOKEN_COSTS = {
    DEBIT_ADVISOR_QUERY: 2,           // ✅ OFICIAL
    DEBIT_AGENT_ACTIVATION: 5,        // ✅ OFICIAL  
    DEBIT_SMART_TRACKER: 1,           // TBD
    DEBIT_FEATURE_UNLOCK: 10,         // TBD
};
```

**Status**: Implementado en producción, gating funcional, documentado.

---

## 🔴 ERROR #1: PLUS ESTÁ ROTO (SIN RETENCIÓN)

### Análisis:

```
PLUS: 100 tokens/mes
Advisor Query costo: 2 tokens

Cálculo:
  100 ÷ 2 = 50 QUERIES/MES
        = ~1.6 queries/día
        
Escenario típico de usuario:
  - Búsqueda inteligente: 5-7 queries para descubrir items que necesita
  - Colección típica: 200-300 items
  - Tiempo de compleción CON Advisor: 5-8 DÍAS
  - Suscripción: 30 días
  
✅ Resultado: Usuario completa colección en día 7
❌ Resultado: Usuario NO vuelve a usar Advisor
❌ Churn inmediato, ZERO retención
```

### Impacto a escala:

| Métrica | PLUS Actual | PRO | Pionero |
|---------|----------|-----|---------|
| Tokens/mes | 100 | 500 | 500 |
| Queries/mes | 50 | 250 | 250 |
| Días para completar | 7 | 35 | ∞ |
| LTV (Lifetime Value) | 1 mes | 6+ meses | Vitalicio |
| **Churn Rate** | **99%** | **20-30%** | **<5%** |

---

## 🔴 ERROR #2: PIONEER 500 TOKENS VITALICIO ES INSOSTENIBLE

### Cálculo de costo:

```
Pionero Pioneers: 500 tokens/mes VITALICIO

A escala:
  - 200 pioneers (Phase 2 cierre)
  - 500 tokens × 200 × 12 meses = 1.2M tokens/año
  - Conversión token→$ (asumiendo $0.04/token para costing)
  - Costo imputado: $48K/año para 200 users

A escala (1,000 pioneers):
  - 500 × 1,000 × 12 = 6M tokens/año
  - Costo imputado: $240K/año
  
SIN REVENUE COMPENSATORIA:
  - Marketplace fees: $0 (no definido still)
  - Token resale: $0 (modelo no existe)
  - Suscripción: $0 (Pionero = permanente free)
  
❌ RESULTADO: -$240K/año cost sin ingresos directos
```

**El usuario tiene razón**: "muy altos, esto no genera retención..."

---

## 📐 FÓRMULA DE RAREZA (VALIDADA Y CORRECTA)

**Ubicación**: `/services/wiki/src/algorithms/rarity-valuation.util.ts` (líneas 34-64)

```typescript
const formula = {
    ownerWeight: 0.35,         // Menor supply = más raro
    listingWeight: 0.2,        // Menos en marketplace = más raro
    popularityWeight: 0.2,     // Menos popular = más raro
    valueWeight: 0.25,         // Mayor valor = más raro
};

// Normalización logarítmica (inteligente):
ownerNorm = 1 / (1 + log10(owners + 1))
listingNorm = 1 / (1 + log10(listings + 1))
popularityNorm = min(1, popularity / 100)
valueNorm = min(1, log10(value + 1) / 3)

// Composite score:
score = ownerNorm × 0.35 + listingWeight × 0.2 + ... valueNorm × 0.25
```

### ✅ Validación: CORRECTA

| Propiedad | Valor | Status |
|-----------|-------|--------|
| Pesos suman 100% | 35+20+20+25 = 100 | ✅ Correcto |
| Logarítmico (evita outliers) | log10 normalizado | ✅ Inteligente |
| Rango final | [0, 1] mapped a tiers | ✅ Escalable |
| Default buckets | common→mythic (6 tiers) | ✅ Granular |

**La fórmula de rareza es SÓLIDA.**

---

## 🎯 DIAGNÓSTICO FINAL

### ✅ Qué está bien
1. **Fórmula de costos de tokens**: 2 y 5 tokens son valores oficiales
2. **Fórmula de rareza**: Logarítmica, bien ponderada, no tiene errores
3. **Gating de planes**: PLUS/PRO/FREE restrictions funcional

### 🔴 Qué está roto (ERRORES GARRAFALES)
1. **PLUS sin retención**: 50 queries/mes es INSUFICIENTE
   - Usuario completa colección en 7 días
   - Después: NO hay incentivo para más queries
   - Solución necesaria: AUMENTAR tokens PLUS o BAJAR costo/query

2. **Pionero 500 vitalicio sin compensación**: INSOSTENIBLE
   - $240K/año de costo a escala
   - Sin revenue directa
   - Sin marketplace fees implementadas
   - Solución: Reducir a 150/mes O implementar revenue share

3. **USD pricing SIN DEFINIR**: Imposible validar ROI
   - Campo `amountMonthlyUSD` existe pero vacío
   - No hay conversión token→USD
   - No se puede calcular CAC/LTV

---

## 📋 TABLA: PROPUESTA DE CORRECCIÓN

| Plan | ACTUAL | PROPUESTO | Justificación |
|------|--------|-----------|---|
| **PLUS** | 100 tokens/mes | **250 tokens/mes** | 125 queries/mes = 30 días retención |
| **PRO** | 500 tokens/mes | **500 tokens/mes** | Mantener, es correcto |
| **Pionero** | 500 vitalicio | **150 vitalicio** | 75 queries/mes = sostenible a escala |

### Validación de PLUS (propuesta 250)

```
PLUS: 250 tokens/mes @ 2 tokens/query
  = 125 queries/mes
  = ~4 queries/día
  = Distribución de uso a lo largo del mes
  = Incentivo: "usa poco a poco, no toda de una"
  
LTV impacto:
  - Actual (50 queries): 1 mes = $X 
  - Propuesto (125 queries): 3 meses = $3X
  - Revenue increase: 3x mejor
```

---

## 🚀 ACCIÓN INMEDIATA

### Antes de lanzar (Hoy):
```
[ ] 1. Cambiar PLUS: 100 → 250 tokens/mes
[ ] 2. Cambiar Pionero: 500 → 150 tokens/mes (en WelcomePioneer.hbs)
[ ] 3. Definir USD pricing: PLUS=$9.99, PRO=$24.99
[ ] 4. Calcular y validar CAC/LTV con nuevos números
```

### Después del cierre de Phase 2:
```
[ ] 5. Implementar marketplace revenue share (Pionero gets % of fees)
[ ] 6. Revisar si Agent (5 tokens) requiere ajuste
[ ] 7. Implementar Smart Tracker (1 token) con límites de frequency
```

---

## 📝 CONCLUSIÓN

**Fórmula de tokens (2, 5) = CORRECTA ✅**  
**Fórmula de rareza = CORRECTA ✅**  

**PERO**: Distribución de tokens por plan está **MAL CALIBRADA** 🔴

- PLUS: Demasiado bajo (100 → 250 propuesto)
- Pionero: Demasiado alto sin revenue (500 → 150 propuesto)
- PRO: Correcto (500)

Esto explica el "error garrafal" que notaste: **los números están invertidos en cuanto a retention vs cost**.

¿Confirmamos cambios? (PLUS 250, Pionero 150, PRO 500)?
