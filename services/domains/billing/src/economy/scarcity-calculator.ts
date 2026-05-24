/**
 * Scarcity-aware token cost calculator (v1.0.0 canónica, lanzamiento 2026).
 *
 * Pura. Sin DB, sin side effects. Consume señales de mercado de Collexionis
 * + la policy y devuelve costo en USD + breakdown auditable que DEBE
 * persistirse en EconomyTokenLedger.
 *
 * Fórmula (ver /legal/economy y token-pricing.v2.json):
 *
 *   rarityFactor    = clamp((rarityMaxLog10 - log10(max(worldCount,1))) / rarityMaxLog10, 0, 1)
 *   scarcityMult    = clamp(
 *                       1 + rarityWeight * rarityFactor * (1 - supplyRatio) * (1 - visibilityRatio),
 *                       scarcityBounds.min,
 *                       scarcityBounds.max,
 *                     )
 *   scarcityCostUsd = base_infra * scarcityMult * marketFriction * margin * actionIntensity
 *   finalCostUsd    = marketValueUsd > 0
 *                       ? min(scarcityCostUsd, marketValueUsd * marketValueCapPct)
 *                       : scarcityCostUsd
 *   tokens          = max(floor[actionType], round(finalCostUsd / aiTokenValueUsd))
 *
 * `rarityFactor` es lineal en log10(worldCount): refleja la percepción
 * humana de la rareza (pasar de 1M a 100k ejemplares se siente similar a
 * pasar de 100k a 10k). Multiplicador ~6× para ítem único vs ~1.2× para
 * ítem ultra-común.
 *
 * Justicia: cuando marketValueUsd es conocido, jamás se cobra más que un
 * pequeño porcentaje (advisor 12%, agent 35%) del valor real del ítem.
 */
import type { TokenPricingPolicy, ActionType } from './token-pricing.policy';
import {
  getActionIntensity,
  getFloorTokens,
  getMarketValueCapPct,
} from './token-pricing.policy';

export interface ScarcityInputs {
  rarityScore: number;
  supplyRatio: number;
  visibilityRatio: number;
  marketValueUsd?: number;
  actionType?: ActionType;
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
  rarityFactor: number;
  supplyRatio: number;
  visibilityRatio: number;
  scarcityMultiplier: number;
  marketFrictionMultiplier: number;
  marginMultiplier: number;
  actionIntensityMultiplier: number;
  actionType: ActionType;
  marketValueUsd: number | null;
  marketValueCapUsd: number | null;
  marketValueCapPct: number;
  capApplied: boolean;
  floorTokensApplied: boolean;
  pricingVersion: string;
  aiTokensConsumed: number;
}

function clamp(value: number, min: number, max: number): number {
  if (Number.isNaN(value)) return min;
  return Math.min(max, Math.max(min, value));
}

export function computeRarityFactor(
  rarityScore: number,
  policy: TokenPricingPolicy,
): number {
  const rarityMaxLog10 = Math.max(1, policy.inputs.rarity_max_log10.default);
  const safeWorldCount = Math.max(1, rarityScore || 1);
  const ratio = (rarityMaxLog10 - Math.log10(safeWorldCount)) / rarityMaxLog10;
  return clamp(ratio, 0, 1);
}

export function computeScarcityMultiplier(
  inputs: ScarcityInputs,
  policy: TokenPricingPolicy,
): number {
  const supply = clamp(inputs.supplyRatio, 0, 1);
  const visibility = clamp(inputs.visibilityRatio, 0, 1);
  const rarityFactor = computeRarityFactor(inputs.rarityScore, policy);
  const weight = policy.inputs.rarity_weight.default;

  const raw = 1 + weight * rarityFactor * (1 - supply) * (1 - visibility);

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

  const actionType: ActionType = inputs.actionType ?? 'advisor';
  const actionIntensity = getActionIntensity(actionType, policy);
  const marketValueCapPct = getMarketValueCapPct(actionType, policy);
  const floorTokens = getFloorTokens(actionType, policy);

  const rarityFactor = computeRarityFactor(inputs.rarityScore, policy);
  const scarcityMultiplier = computeScarcityMultiplier(inputs, policy);
  const scarcityCostUsd =
    baseCostUsd * scarcityMultiplier * marketFriction * margin * actionIntensity;

  const hasMarketValue =
    typeof inputs.marketValueUsd === 'number' &&
    Number.isFinite(inputs.marketValueUsd) &&
    inputs.marketValueUsd > 0;
  const marketValueCapUsd = hasMarketValue
    ? (inputs.marketValueUsd as number) * marketValueCapPct
    : null;
  const capApplied = hasMarketValue && (marketValueCapUsd as number) < scarcityCostUsd;
  const finalCostUsd = capApplied ? (marketValueCapUsd as number) : scarcityCostUsd;

  const aiTokenValueUsd = policy.unit.aiTokenValueUsd;
  const tokensFromFormula = aiTokenValueUsd > 0
    ? Math.max(1, Math.round(finalCostUsd / aiTokenValueUsd))
    : 1;
  const aiTokensConsumed = Math.max(floorTokens, tokensFromFormula);
  const floorTokensApplied = tokensFromFormula < floorTokens;

  return {
    baseCostUsd: round(baseCostUsd, 8),
    finalCostUsd: round(finalCostUsd, 8),
    rarityScore: inputs.rarityScore,
    rarityFactor: round(rarityFactor, 6),
    supplyRatio: clamp(inputs.supplyRatio, 0, 1),
    visibilityRatio: clamp(inputs.visibilityRatio, 0, 1),
    scarcityMultiplier: round(scarcityMultiplier, 6),
    marketFrictionMultiplier: marketFriction,
    marginMultiplier: margin,
    actionIntensityMultiplier: actionIntensity,
    actionType,
    marketValueUsd: hasMarketValue ? round(inputs.marketValueUsd as number, 6) : null,
    marketValueCapUsd: marketValueCapUsd != null ? round(marketValueCapUsd, 8) : null,
    marketValueCapPct,
    capApplied,
    floorTokensApplied,
    pricingVersion: policy.version,
    aiTokensConsumed,
  };
}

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
