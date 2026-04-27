/**
 * Standard layout contracts for card and list feature components.
 * These derive normalized spacing values from FeatureCardMetrics / FeatureListMetrics
 * so all card/list renderers use consistent gap calculations.
 */

import type { FeatureCardMetrics, FeatureListMetrics } from './feature-layout';

export interface CardLayoutContract {
  /** Recommended gap between info slots (text lines, badges, meta rows). */
  infoGap: number;
}

export interface ListLayoutContract {
  /** Recommended gap between info slots inside list rows. */
  infoGap: number;
}

/**
 * Derive the standard card layout contract from FeatureCardMetrics.
 * The infoGap is scaled relative to layoutScale so tight/loose cards feel consistent.
 */
export function getStandardCardLayoutContract(metrics: FeatureCardMetrics): CardLayoutContract {
  const base = metrics.isXs ? 4 : metrics.isSm ? 5 : 6;
  return {
    infoGap: Math.max(3, Math.round(base * metrics.layoutScale)),
  };
}

/**
 * Derive the standard list layout contract from FeatureListMetrics.
 * The infoGap is derived from the row scale factor.
 */
export function getStandardListLayoutContract(metrics: FeatureListMetrics): ListLayoutContract {
  const base = metrics.isXs ? 4 : metrics.isSm ? 5 : 6;
  return {
    infoGap: Math.max(3, Math.round(base * metrics.scale)),
  };
}
