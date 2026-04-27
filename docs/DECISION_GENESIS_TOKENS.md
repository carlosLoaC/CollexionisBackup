# DECISION MATRIX: GENESIS PIONEERS TOKEN ECONOMY

## EL DILEMA

Actual: 500 tokens/mes vitalicio = **$240K/año cost at scale**

Pregunta: ¿Reducimos generous pero insostenible? ¿O implementamos revenue share?

---

## OPCIÓN A: REDUCIR TOKENS A 150/MES (RECOMENDADO)

### 📊 MATH:

```
Genesis Pioneer Premium:
  - 150 tokens/mes vitalicio (vs 500)
  - Badge permanente + Wiki editor role + Governance voice
  - Costo imputado: $72/año (vs $240/año)
  
Scale Economics (1,000 Genesis users):
  - Annual cost to company: $72,000
  - User satisfaction: "Still generous" (150 > PLUS 100)
  - Incentive preserved: "Want 500? Subscribe to PRO"
  - Sustainability: ✅ GREEN

Behavior Design:
  - Genesis user with 150 tokens/mes = 75 advisor queries/mes = 900/yr
  - ~33% of PRO users' tokens (who get 500)
  - Exclusive value: Wiki editor + governance voice (not tokens)
```

### ✅ PROS:
- Economically sustainable
- Retains upgrade incentive
- Simple to implement (1-line change in template)
- Aligns with master plan monetization phase
- Preserves "exclusive status" via roles (no pure token degradation)

### ❌ CONS:
- Pioneers might feel "tokens reduced"
- Less attractive initial offer
- Requires communication (email + in-app notification)

### 🎯 RECOMMENDATION IF: 
- You want conservative, sustainable economics
- You prioritize long-term scale over pioneer perception
- Marketplace is secondary revenue (not primary)

---

## OPCIÓN B: MANTENER 500 TOKENS + REVENUE SHARE

### 📊 MATH:

```
Genesis Pioneer Premium:
  - 500 tokens/mes vitalicio (mantener)
  - 30% revenue share de transaction fees
  - Badge permanente + Wiki editor role + Governance voice
  - Costo imputado: -$240/año PERO offset by fees
  
Scale Economics (1,000 Genesis users):
  - Annual cost (tokens): $240,000
  - Trading volume at scale: $200M/year (conservative)
  - 2% transaction fees = $4M/year
  - 30% to Genesis pioneers = $1.2M/year
  - Net cost: $240K - $1.2M = BREAKING EVEN
  - Plus: Aligns incentives (pioneers benefit from marketplace growth)

Behavior Design:
  - Genesis user with 500 tokens = all features unlimited
  - Revenue share = "You prosper when marketplace prospers"
  - Retention: VERY HIGH (skin in the game)
  - LTV: Much higher (10-15% of users might = 30%+ of $4M fees)
```

### ✅ PROS:
- Keeps pioneer offer generous (500 tokens)
- Aligns incentives (revenue share)
- Positions pioneers as "co-founders" (governance + fees)
- Much higher retention if executed right
- Matches master plan philosophy ("somos coleccionistas que ganamos juntos")

### ❌ CONS:
- Complex: need revenue tracking per pioneer
- Requires billing infrastructure for payouts
- Legal: need terms of service for revenue share
- Pioneer expectation management (not all will qualify for fees)
- Takes 3-6 months to implement fully

### 🎯 RECOMMENDATION IF:
- You believe marketplace is your primary revenue (not tokens/subscriptions)
- You have runway for revenue share infrastructure
- You want pioneers as long-term advocates/influencers
- Growth > short-term margin

---

## HYBRID OPTION C: TIERED GENESIS

```
Genesis Pioneer Tier 1 (first 100 pioneers):
  - 500 tokens/mes + 30% revenue share
  - "Founding Circle" positioning
  
Genesis Pioneer Tier 2 (101-500 pioneers, closes Phase 2):
  - 250 tokens/mes + 20% revenue share
  - "Genesis Member" positioning
  
Genesis Pioneer Tier 3 (501+, closed at scale):
  - 150 tokens/mes + 10% revenue share OR just community status
  - "Pioneer" positioning
```

**Advantage**: Preserves scarcity + incentive gradient  
**Disadvantage**: Complexity (3 email templates, 3 tiers in tokens table)

---

## MY RECOMMENDATION

**CHOOSE OPTION A (Reduce to 150/mo) FOR PHASE 1-2**

**Rationale**:
1. **Right now**: You need bootstrap capital + predictable economics for runway
2. **Closed beta**: Genesis is 100-200 users max, sentiment risk is lower
3. **SEO + master plan**: 150 tokens is STILL exclusive (1.5x PLUS), doesn't signal "less than premium"
4. **Revenue model**: Marketplace fees will drive LTV, not token giveaway
5. **Flexibility**: Easy pivot to Option B in Phase 4 when marketplace is validated

**Implementation**:
- Email doesn't say "reduced" → just says "150 tokens/scanner al mes, vitalicio"
- Emphasize other benefits: Wiki editor role, governance voice, founding member badge
- Plan revenue share infrastructure for Phase 4 (post Phase-2 validation)

---

## ACTION ITEMS  

### If you choose Option A:
```
[ ] 1. Update WelcomeGenesis.hbs: "500" → "150"
[ ] 2. Rename: WelcomeGenesis.hbs → PioneerGenesisBenefit.hbs
[ ] 3. Add to email: "Como pionero: Wiki editor + Governance voice + Badge"
[ ] 4. Create notification if user receives earlier email (grandfather clause?)
[ ] 5. Test in 3 email clients
```

### If you choose Option B:
```
[ ] 1. Keep 500 tokens in email
[ ] 2. Create billing.revenue-share.ts service (tracks pioneer transactions)
[ ] 3. Update terms of service (revenue share eligibility)
[ ] 4. Create dashboard for pioneers to see earnings
[ ] 5. Choose payout method (Stripe Connect, manual, etc.)
```

### If unsure (Hybrid):
```
[ ] 1. Close Phase 2 first (validate Genesis cohort size)
[ ] 2. THEN decide based on actual user feedback
[ ] 3. For NOW: Use Option A + note in roadmap "Phase 4: revenue share"
```

---

**DECISION NEEDED FROM YOU**: Option A, B, or C + Expected date?

Once confirmed, I'll implement templates + update pricing infrastructure.
