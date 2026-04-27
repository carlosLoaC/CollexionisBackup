/**
 * Scarcity-aware token pricing policy loader.
 *
 * The policy JSON lives under services/domains/billing/policies/ and is
 * versioned with semver. Keeping a single loader in code ensures that every
 * downstream consumer (EconomyService, docs, simulations) uses the same shape.
 *
 * IMPORTANT: all numeric values in the policy are provisional during beta.
 * Do not embed hard-coded prices in services — always read from the policy.
 */
import policy from '../../policies/token-pricing.v1.json';

export interface TokenPricingPolicy {
  policyId: string;
  version: string;
  effectiveDate: string;
  status: 'beta' | 'active' | 'deprecated';
  unit: { aiTokenValueUsd: number };
  inputs: {
    base_infra_cost_usd: { defaultUsd: number };
    visibility_ratio: { halfLifeDays: number };
  };
  multipliers: {
    marketFriction: { default: number };
    margin: { default: number };
    scarcityBounds: { min: number; max: number };
  };
}

const POLICY = policy as unknown as TokenPricingPolicy;

export function getTokenPricingPolicy(): TokenPricingPolicy {
  return POLICY;
}

export function getPolicyVersion(): string {
  return POLICY.version;
}
