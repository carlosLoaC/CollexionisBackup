/**
 * Iconography — canonical icon catalog.
 *
 * Single source of truth for status / condition / rarity icon pairings.
 * Every icon below was chosen so its silhouette ALONE communicates the
 * concept (no label required). Icons NEVER repeat across categories —
 * seeing one icon, the user always maps it back to exactly one concept.
 *
 * Usage:
 *   import { StatusIcon, ConditionIcon, RarityIcon } from '@/constants/iconography';
 *   <StatusIcon status="ForSale" size={14} color={palette.uiBadgeAccentText} />
 *
 * Or for layouts where you build the icon manually:
 *   const spec = getStatusIcon('ForSale');
 *   <Ionicons name={spec.name} ... />   // when spec.set === 'ion'
 *   <MaterialCommunityIcons name={spec.name} ... />  // when spec.set === 'mci'
 */

import { Ionicons } from '@expo/vector-icons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import React from 'react';
import { Rarity } from '@collexionis/lib';

// -----------------------------------------------------------------------
// Types
// -----------------------------------------------------------------------

export type IconSet = 'ion' | 'mci';

export interface IconSpec {
  set: IconSet;
  /** Icon name in its source library. */
  name: string;
  /** Short human-readable rationale — useful for future docs / pickers. */
  rationale: string;
}

// Mirrors lib's ShowcaseStatus union (we re-declare locally to avoid a
// shared-lib dependency just for an icon catalog).
export type StatusKey = 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';

// Mirrors lib's ItemCondition enum.
export type ConditionKey =
  | 'FactorySealed'
  | 'Mint'
  | 'NearMint'
  | 'Excellent'
  | 'VeryGood'
  | 'Good'
  | 'Fair'
  | 'Poor'
  | 'Damaged';

// Rarity enum stores lowercase keys (`common`, `uncommon`, ...). We accept
// the canonical lowercase here. Upstream callers can normalize via the
// helper `normalizeRarityKey`.
export type RarityKey =
  | 'common'
  | 'uncommon'
  | 'rare'
  | 'epic'
  | 'legendary'
  | 'mythic';

// -----------------------------------------------------------------------
// STATUS — business intent on the marketplace.
// -----------------------------------------------------------------------
// Each status reuses the icon already cemented in the public showcase
// chips / CTAs (`pricetag-outline`, `swap-horizontal-outline`, `gavel`,
// `sync-outline`). Locking them down here prevents any further drift.
export const STATUS_ICONS: Record<StatusKey, IconSpec> = {
  ForSale: {
    set: 'ion',
    name: 'pricetag-outline',
    rationale: 'Price tag = explicit sale intent.',
  },
  ForTrade: {
    set: 'ion',
    name: 'swap-horizontal-outline',
    rationale: 'Bidirectional arrows = exchange / trade.',
  },
  ForAuction: {
    set: 'mci',
    name: 'gavel',
    rationale: "Auctioneer's gavel = bid-driven sale.",
  },
  Trading: {
    set: 'ion',
    name: 'sync-outline',
    rationale: 'Cycle arrows = transaction in motion.',
  },
};

// -----------------------------------------------------------------------
// CONDITION — physical state, from "Factory Sealed" down to "Damaged".
// -----------------------------------------------------------------------
// Symbols pick from progressively softer / weaker metaphors so even
// without colour they read as a downward staircase:
//   sealed-box → gem → star → medal → ribbon → thumbs-up → balance → alert → bandage
export const CONDITION_ICONS: Record<ConditionKey, IconSpec> = {
  FactorySealed: {
    set: 'mci',
    name: 'package-variant-closed',
    rationale: 'Sealed box = never opened, factory state.',
  },
  Mint: {
    set: 'mci',
    name: 'diamond-stone',
    rationale: 'Cut gem = pristine, flawless.',
  },
  NearMint: {
    set: 'ion',
    name: 'star-outline',
    rationale: 'Outlined star = exceptional, one notch below perfect.',
  },
  Excellent: {
    set: 'ion',
    name: 'medal-outline',
    rationale: 'Medal = top-tier used condition.',
  },
  VeryGood: {
    set: 'ion',
    name: 'ribbon-outline',
    rationale: 'Ribbon = noteworthy award, second-class.',
  },
  Good: {
    set: 'ion',
    name: 'thumbs-up-outline',
    rationale: 'Thumbs-up = acceptable, approved.',
  },
  Fair: {
    set: 'mci',
    name: 'scale-balance',
    rationale: 'Balance scale = neither great nor bad.',
  },
  Poor: {
    set: 'ion',
    name: 'alert-outline',
    rationale: 'Alert triangle = warning, sub-par.',
  },
  Damaged: {
    set: 'mci',
    name: 'bandage',
    rationale: 'Bandage = injured / harmed item.',
  },
};

// -----------------------------------------------------------------------
// RARITY — scarcity tier, common → mythic.
// -----------------------------------------------------------------------
// Two-theme stack: nature (abundance) → fire (heat) → electricity → royalty
// → cosmic. Chosen so the silhouettes feel monotonically more "powerful".
// None of these icons appear in STATUS_ICONS or CONDITION_ICONS.
export const RARITY_ICONS: Record<RarityKey, IconSpec> = {
  common: {
    set: 'ion',
    name: 'leaf-outline',
    rationale: 'Leaf = abundant, everyday.',
  },
  uncommon: {
    set: 'mci',
    name: 'sprout-outline',
    rationale: 'Sprout = less abundant than a leaf, still natural.',
  },
  rare: {
    set: 'ion',
    name: 'flame-outline',
    rationale: 'Flame = scarce heat, harder to find.',
  },
  epic: {
    set: 'ion',
    name: 'flash-outline',
    rationale: 'Lightning bolt = epic burst of energy.',
  },
  legendary: {
    set: 'mci',
    name: 'crown-outline',
    rationale: 'Crown = royal status, legendary.',
  },
  mythic: {
    set: 'mci',
    name: 'infinity',
    rationale: 'Infinity = mythical, beyond rarity scales.',
  },
};

// -----------------------------------------------------------------------
// Helpers
// -----------------------------------------------------------------------

export function getStatusIcon(status: StatusKey | string | undefined | null): IconSpec | undefined {
  if (!status) return undefined;
  return STATUS_ICONS[status as StatusKey];
}

export function getConditionIcon(condition: ConditionKey | string | undefined | null): IconSpec | undefined {
  if (!condition) return undefined;
  return CONDITION_ICONS[condition as ConditionKey];
}

/** Accepts both `Rarity.LEGENDARY` ('legendary') and 'LEGENDARY' / 'Legendary'. */
export function normalizeRarityKey(value: Rarity | string | undefined | null): RarityKey | undefined {
  if (!value) return undefined;
  const lower = String(value).trim().toLowerCase() as RarityKey;
  return RARITY_ICONS[lower] ? lower : undefined;
}

export function getRarityIcon(rarity: Rarity | string | undefined | null): IconSpec | undefined {
  const key = normalizeRarityKey(rarity);
  if (!key) return undefined;
  return RARITY_ICONS[key];
}

// -----------------------------------------------------------------------
// React components — thin renderers that delegate to the right icon set.
// -----------------------------------------------------------------------

interface IconRendererProps {
  size?: number;
  color?: string;
  /** When the spec is missing this is rendered (defaults to null). */
  fallback?: React.ReactNode;
}

function renderSpec(spec: IconSpec | undefined, size: number, color: string | undefined, fallback?: React.ReactNode): React.ReactElement | null {
  if (!spec) return (fallback as React.ReactElement) || null;
  if (spec.set === 'ion') {
    return React.createElement(Ionicons as unknown as React.ComponentType<{ name: string; size: number; color?: string }>, { name: spec.name, size, color });
  }
  return React.createElement(MaterialCommunityIcons as unknown as React.ComponentType<{ name: string; size: number; color?: string }>, { name: spec.name, size, color });
}

export const StatusIcon: React.FC<IconRendererProps & { status: StatusKey | string | undefined | null }> = ({
  status,
  size = 14,
  color,
  fallback,
}) => renderSpec(getStatusIcon(status), size, color, fallback);

export const ConditionIcon: React.FC<IconRendererProps & { condition: ConditionKey | string | undefined | null }> = ({
  condition,
  size = 14,
  color,
  fallback,
}) => renderSpec(getConditionIcon(condition), size, color, fallback);

export const RarityIcon: React.FC<IconRendererProps & { rarity: Rarity | string | undefined | null }> = ({
  rarity,
  size = 14,
  color,
  fallback,
}) => renderSpec(getRarityIcon(rarity), size, color, fallback);
