/**
 * Scarcity-aware token pricing policy loader (v2).
 *
 * v2 adds:
 *  - inputs.market_value_usd (optional; enables justicia cap).
 *  - multipliers.actionIntensity (advisor 1× vs agent 3×).
 *  - multipliers.marketValueCap (advisor 8% / agent 25%).
 *  - entitlements grants for FREE / PIONEER_ACHIEVEMENT / PLUS / PRO.
 *
 * Older v1 callers stay compatible: omitting the new fields yields the
 * same numeric result as v1 (action defaults to advisor, marketValueUsd
 * absent ⇒ no cap applied).
 *
 * IMPORTANT: never embed prices in services — always read from the policy.
 */
import policy from '../../policies/token-pricing.v2.json';

export type ActionType = 'advisor' | 'agent';

export interface RefundTier {
  /** Upper bound in hours; null = open-ended (always applies if reached). */
  withinHours: number | null;
  /** 0..1; fraction of the original DEBIT refunded as CREDIT. */
  refundPct: number;
  /** Stable machine label persisted in the ledger metadata. */
  label: string;
  description?: string;
}

export interface TokenBundleTier {
  code: string;
  name: string;
  tokens: number;
  priceCopCents: number;
  priceCop: number;
  copPerToken: number;
  discountVsBase: number;
  description?: string;
}

export interface MarketplaceCommissionPolicy {
  rate: number;
  floor: number;
  ceiling: number;
  publicationFee: {
    schedule: Array<{ maxPriceCop: number | null; tokens: number }>;
  };
}

export interface PurchaseRulesPolicy {
  tokenBundles: {
    refundable: boolean;
    chargebackPolicy?: string;
    rules: string[];
  };
  subscriptions: {
    refundable: boolean;
    graceHours?: number;
    rules: string[];
  };
}

export interface MarketplaceEnforcementPolicy {
  sellerNonDelivery?: {
    strikeThresholds: number[];
    penalties: string[];
    automaticTokenPenalty?: { enabled: boolean; tokens: number; reason?: string };
  };
  buyerNoShow?: {
    strikeThresholds: number[];
    penalties: string[];
    automaticTokenPenalty?: { enabled: boolean; tokens: number; reason?: string };
  };
}

export interface TokenPricingPolicy {
  policyId: string;
  version: string;
  effectiveDate: string;
  status: 'beta' | 'active' | 'deprecated';
  unit: { aiTokenValueUsd: number; aiTokenValueCop?: number };
  inputs: {
    base_infra_cost_usd: { defaultUsd: number };
    rarity_max_log10: { default: number };
    rarity_weight: { default: number };
    visibility_ratio: { halfLifeDays: number };
  };
  multipliers: {
    marketFriction: { default: number };
    margin: { default: number };
    scarcityBounds: { min: number; max: number };
    actionIntensity: { advisor: number; agent: number };
    marketValueCap: { advisorPct: number; agentPct: number };
  };
  floors: {
    advisorTokens: number;
    agentTokens: number;
  };
  entitlements: Record<
    'FREE' | 'PIONEER_ACHIEVEMENT' | 'PLUS' | 'PRO',
    {
      aiTokensMonthly: number;
      aiTokensGrantOnJoin: number;
      accumulates: boolean;
      neverExpires?: boolean;
      bundleDiscountPct?: number;
    }
  >;
  bundles?: { tiers: TokenBundleTier[] };
  marketplaceCommission?: MarketplaceCommissionPolicy;
  purchaseRules?: PurchaseRulesPolicy;
  marketplaceEnforcement?: MarketplaceEnforcementPolicy;
  refunds: {
    schedule: RefundTier[];
    rules: string[];
  };
}

const POLICY = policy as unknown as TokenPricingPolicy;

export function getTokenPricingPolicy(): TokenPricingPolicy {
  return POLICY;
}

export function getPolicyVersion(): string {
  return POLICY.version;
}

export function getActionIntensity(
  action: ActionType,
  policy: TokenPricingPolicy = POLICY,
): number {
  return action === 'agent'
    ? policy.multipliers.actionIntensity.agent
    : policy.multipliers.actionIntensity.advisor;
}

export function getMarketValueCapPct(
  action: ActionType,
  policy: TokenPricingPolicy = POLICY,
): number {
  return action === 'agent'
    ? policy.multipliers.marketValueCap.agentPct
    : policy.multipliers.marketValueCap.advisorPct;
}

export function getFloorTokens(
  action: ActionType,
  policy: TokenPricingPolicy = POLICY,
): number {
  return action === 'agent' ? policy.floors.agentTokens : policy.floors.advisorTokens;
}

/**
 * Select the refund tier that applies for `elapsedHours` since the original
 * activation. Tiers are evaluated in declaration order so the FIRST one whose
 * `withinHours` bound is >= elapsedHours wins. A tier with `withinHours: null`
 * is treated as an open-ended catch-all (use as last tier in the schedule).
 *
 * Returns the tier and an `isForced` flag the caller can override for
 * platform-initiated cancellations (which must always refund 100%).
 */
export function selectRefundTier(
  elapsedHours: number,
  policy: TokenPricingPolicy = POLICY,
): RefundTier {
  const schedule = policy.refunds.schedule;
  for (const tier of schedule) {
    if (tier.withinHours === null) return tier;
    if (elapsedHours <= tier.withinHours) return tier;
  }
  // Defensive: if the schedule is empty or none matched, refund nothing.
  return { withinHours: null, refundPct: 0, label: 'no_refund' };
}

/**
 * Compute the number of tokens to refund given the original debit and the
 * elapsed time since activation. Always rounds down to avoid over-refund.
 *
 * @param originalTokensCharged tokens debited at activation time
 * @param elapsedHours          hours since the original DEBIT
 * @param forceFull             override (platform-initiated cancellations)
 */
export function computeRefundTokens(
  originalTokensCharged: number,
  elapsedHours: number,
  forceFull = false,
  policy: TokenPricingPolicy = POLICY,
): { tokensRefunded: number; tier: RefundTier; refundPctApplied: number } {
  const tier = selectRefundTier(elapsedHours, policy);
  const pct = forceFull ? 1.0 : tier.refundPct;
  const tokensRefunded = Math.max(0, Math.floor(originalTokensCharged * pct));
  return { tokensRefunded, tier, refundPctApplied: pct };
}
