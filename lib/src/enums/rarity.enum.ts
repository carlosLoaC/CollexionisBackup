/**
 * Enum y configuración de Rareza (Rarity)
 */

export enum Rarity {
  COMMON = 'common',
  UNCOMMON = 'uncommon',
  RARE = 'rare',
  EPIC = 'epic',
  LEGENDARY = 'legendary',
  MYTHIC = 'mythic',
}

export interface RarityConfig {
  label: string;
  color: string;
  badgeClass: string;
}

export const RARITY_CONFIG: Record<Rarity, RarityConfig> = {
  [Rarity.COMMON]: {
    label: 'Común',
    color: '#9CA3AF',
    badgeClass: 'bg-muted text-muted-foreground',
  },
  [Rarity.UNCOMMON]: {
    label: 'Infrecuente',
    color: '#10B981',
    badgeClass: 'bg-[hsl(var(--cx-success)/0.12)] text-[hsl(var(--cx-success))]',
  },
  [Rarity.RARE]: {
    label: 'Raro',
    color: '#3B82F6',
    badgeClass: 'bg-[hsl(var(--cx-info)/0.12)] text-[hsl(var(--cx-info))]',
  },
  [Rarity.EPIC]: {
    label: 'Épico',
    color: '#A855F7',
    badgeClass: 'bg-[hsl(var(--cx-secondary)/0.12)] text-[hsl(var(--cx-secondary))]',
  },
  [Rarity.LEGENDARY]: {
    label: 'Legendario',
    color: '#F59E0B',
    badgeClass: 'bg-[hsl(var(--cx-warning)/0.12)] text-[hsl(var(--cx-warning))]',
  },
  [Rarity.MYTHIC]: {
    label: 'Mítico',
    color: '#EC4899',
    badgeClass: 'bg-[hsl(var(--cx-accent)/0.12)] text-[hsl(var(--cx-accent))]',
  },
};

/**
 * Obtener configuración de rareza
 */
export function getRarityConfig(rarity?: string | null): RarityConfig {
  const key = (rarity || '').toLowerCase() as Rarity;
  return (
    RARITY_CONFIG[key] || {
      label: rarity || 'N/A',
      color: '#9CA3AF',
      badgeClass: 'bg-gray-200 text-gray-800',
    }
  );
}
