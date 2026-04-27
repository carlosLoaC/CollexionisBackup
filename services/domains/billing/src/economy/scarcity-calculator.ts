/**
 * Scarcity-aware token cost calculator.
 *
 * Pure function. No DB access, no side effects. Consumes raw Collexionis
 * market signals and a policy object and returns the USD cost plus an
 * auditable breakdown that MUST be persisted into EconomyTokenLedger.
 *
 * Formula (see /legal/economy and token-pricing.v1.json):
 *   token_cost = base_infra * scarcity_mult * market_friction * margin
 *   scarcity_mult = clamp(
 *     1 + (1 - supply_ratio) * (1 - visibility_ratio) * (1 / max(rarity_score, 1)),
 *     scarcityBounds.min,
 *     scarcityBounds.max,
 *   )
 */
import type { TokenPricingPolicy } from './token-pricing.policy';

export interface ScarcityInputs {
  /**
   * worldCount — total known copies of the item across the Collexionis
   * universe. Must be >= 1. Lower values increase the price.
   */
  rarityScore: number;
  /**
   * sum(repeated_units_in_user_inventories) / active_collectors.
   * Clamped to [0,1]. Higher means more duplicates available → cheaper.
   */
  supplyRatio: number;
  /**
   * exp(-days_since_last_listed / half_life_days). In (0,1]. Higher means
   * the item was listed recently → cheaper.
   */
  visibilityRatio: number;
}

export interface PricingOverrides {
  baseCostUsd?: number;
  marketFriction?: number;
  margin?: number;
}

export interface PricingBreakdown {
  baseCostUsd: number;
  finalCostUsd: number;
  rarityScore: number;
  supplyRatio: number;
  visibilityRatio: number;
  scarcityMultiplier: number;
  marketFrictionMultiplier: number;
  marginMultiplier: number;
  pricingVersion: string;
  aiTokensConsumed: number;
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function computeScarcityMultiplier(
  inputs: ScarcityInputs,
  policy: TokenPricingPolicy,
): number {
  const supply = clamp(inputs.supplyRatio, 0, 1);
  const visibility = clamp(inputs.visibilityRatio, 0, 1);
  const rarity = Math.max(1, inputs.rarityScore || 1);

  const raw = 1 + (1 - supply) * (1 - visibility) * (1 / rarity);

  const { min, max } = policy.multipliers.scarcityBounds;
  return clamp(raw, min, max);
}

export function computeTokenCost(
  inputs: ScarcityInputs,
  policy: TokenPricingPolicy,
  overrides: PricingOverrides = {},
): PricingBreakdown {
  const baseCostUsd = overrides.baseCostUsd ?? policy.inputs.base_infra_cost_usd.defaultUsd;
  const marketFriction = overrides.marketFriction ?? policy.multipliers.marketFriction.default;
  const margin = overrides.margin ?? policy.multipliers.margin.default;

  const scarcityMultiplier = computeScarcityMultiplier(inputs, policy);
  const finalCostUsd = baseCostUsd * scarcityMultiplier * marketFriction * margin;

  const aiTokenValueUsd = policy.unit.aiTokenValueUsd;
  const aiTokensConsumed = aiTokenValueUsd > 0
    ? Math.max(1, Math.round(finalCostUsd / aiTokenValueUsd))
    : 1;

  return {
    baseCostUsd: round(baseCostUsd, 8),
    finalCostUsd: round(finalCostUsd, 8),
    rarityScore: inputs.rarityScore,
    supplyRatio: clamp(inputs.supplyRatio, 0, 1),
    visibilityRatio: clamp(inputs.visibilityRatio, 0, 1),
    scarcityMultiplier: round(scarcityMultiplier, 6),
    marketFrictionMultiplier: marketFriction,
    marginMultiplier: margin,
    pricingVersion: policy.version,
    aiTokensConsumed,
  };
}

/**
 * Visibility helper: convert the last-seen timestamp of an item in the
 * marketplace into a visibility ratio using exponential decay.
 */
export function computeVisibilityRatio(
  lastListedAt: Date | null | undefined,
  policy: TokenPricingPolicy,
  now: Date = new Date(),
): number {
  if (!lastListedAt) return 0;
  const halfLifeDays = Math.max(1, policy.inputs.visibility_ratio.halfLifeDays);
  const days = Math.max(0, (now.getTime() - lastListedAt.getTime()) / 86_400_000);
  return Math.exp(-days / halfLifeDays);
}

function round(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round(value * factor) / factor;
}
