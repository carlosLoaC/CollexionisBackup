import { computeScarcityMultiplier, computeTokenCost, computeVisibilityRatio } from './scarcity-calculator';
import { getTokenPricingPolicy } from './token-pricing.policy';

describe('scarcity-calculator', () => {
  const policy = getTokenPricingPolicy();

  it('returns multiplier=1 when supply and visibility are both high', () => {
    const m = computeScarcityMultiplier(
      { rarityScore: 1000, supplyRatio: 1, visibilityRatio: 1 },
      policy,
    );
    expect(m).toBeCloseTo(1, 5);
  });

  it('increases multiplier when rarity is extreme and supply/visibility are low', () => {
    const low = computeScarcityMultiplier(
      { rarityScore: 1000, supplyRatio: 0.9, visibilityRatio: 0.9 },
      policy,
    );
    const high = computeScarcityMultiplier(
      { rarityScore: 1, supplyRatio: 0, visibilityRatio: 0 },
      policy,
    );
    expect(high).toBeGreaterThan(low);
  });

  it('clamps the multiplier to the policy bounds', () => {
    const m = computeScarcityMultiplier(
      { rarityScore: 1, supplyRatio: 0, visibilityRatio: 0 },
      policy,
    );
    expect(m).toBeLessThanOrEqual(policy.multipliers.scarcityBounds.max);
    expect(m).toBeGreaterThanOrEqual(policy.multipliers.scarcityBounds.min);
  });

  it('computeTokenCost always yields at least 1 AIToken', () => {
    const breakdown = computeTokenCost(
      { rarityScore: 10_000, supplyRatio: 1, visibilityRatio: 1 },
      policy,
    );
    expect(breakdown.aiTokensConsumed).toBeGreaterThanOrEqual(1);
    expect(breakdown.pricingVersion).toBe(policy.version);
  });

  it('computeVisibilityRatio decays with age', () => {
    const now = new Date('2026-04-22T00:00:00Z');
    const recent = new Date('2026-04-21T00:00:00Z');
    const old = new Date('2025-01-01T00:00:00Z');
    const vRecent = computeVisibilityRatio(recent, policy, now);
    const vOld = computeVisibilityRatio(old, policy, now);
    expect(vRecent).toBeGreaterThan(vOld);
    expect(vRecent).toBeLessThanOrEqual(1);
    expect(vOld).toBeGreaterThan(0);
  });

  it('returns 0 visibility when lastListedAt is null', () => {
    expect(computeVisibilityRatio(null, policy)).toBe(0);
  });

  it('escala fuerte con rareza (log-rareza): ítem único multiplica scarcity al menos 3× vs ultra-común', () => {
    const common = computeTokenCost(
      { rarityScore: 1_000_000, supplyRatio: 0, visibilityRatio: 0, actionType: 'advisor' },
      policy,
    );
    const unique = computeTokenCost(
      { rarityScore: 1, supplyRatio: 0, visibilityRatio: 0, actionType: 'advisor' },
      policy,
    );
    expect(unique.scarcityMultiplier).toBeGreaterThan(common.scarcityMultiplier);
    expect(unique.scarcityMultiplier / common.scarcityMultiplier).toBeGreaterThanOrEqual(3);
    expect(unique.aiTokensConsumed).toBeGreaterThan(common.aiTokensConsumed);
  });

  it('aplica floor advisor=5 y agent=15 cuando la fórmula da menos', () => {
    const advisor = computeTokenCost(
      { rarityScore: 1_000_000, supplyRatio: 1, visibilityRatio: 1, actionType: 'advisor', marketValueUsd: 0.01 },
      policy,
    );
    const agent = computeTokenCost(
      { rarityScore: 1_000_000, supplyRatio: 1, visibilityRatio: 1, actionType: 'agent', marketValueUsd: 0.01 },
      policy,
    );
    expect(advisor.aiTokensConsumed).toBe(policy.floors.advisorTokens);
    expect(agent.aiTokensConsumed).toBe(policy.floors.agentTokens);
    expect(advisor.floorTokensApplied).toBe(true);
    expect(agent.floorTokensApplied).toBe(true);
  });

  it('marketValueCap nunca cobra más de 12% (advisor) / 35% (agent) del valor de mercado', () => {
    const advisor = computeTokenCost(
      { rarityScore: 1, supplyRatio: 0, visibilityRatio: 0, actionType: 'advisor', marketValueUsd: 1 },
      policy,
    );
    const agent = computeTokenCost(
      { rarityScore: 1, supplyRatio: 0, visibilityRatio: 0, actionType: 'agent', marketValueUsd: 1 },
      policy,
    );
    expect(advisor.finalCostUsd).toBeLessThanOrEqual(0.12 + 1e-9);
    expect(agent.finalCostUsd).toBeLessThanOrEqual(0.35 + 1e-9);
    expect(advisor.capApplied).toBe(true);
    expect(agent.capApplied).toBe(true);
  });
});
