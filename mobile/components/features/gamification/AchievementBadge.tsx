/**
 * Gamification: AchievementBadge + related helpers.
 *
 * Exports:
 *   - NormalizedAchievement (type)
 *   - AchievementBadge (component)
 *   - AchievementCategoryLabel (component)
 *   - dedupeAchievements (util)
 *   - getPrimaryProfileBadges (util)
 */

import { withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { memo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

// ─── Types ──────────────────────────────────────────────────────────────────

export interface NormalizedAchievement {
  id: string;
  code: string;
  name: string;
  description?: string | null;
  xpReward: number;
  category?: string | null;
  /** Whether the current user has unlocked this achievement. */
  isUnlocked?: boolean;
  /** ISO date string when the user obtained the achievement. */
  obtainedAt?: string | null;
  /** Display icon / emoji identifier (optional). */
  icon?: string | null;
}

// ─── Component: AchievementBadge ─────────────────────────────────────────────

interface AchievementBadgeProps {
  achievement: NormalizedAchievement;
  /** Compact size (smaller badge, used in rails). */
  compact?: boolean;
  /** Show the name label below the badge. */
  showLabel?: boolean;
  /** Visually dim the badge (for locked achievements). */
  muted?: boolean;
}

function AchievementBadgeComponent({
  achievement,
  compact = false,
  showLabel = true,
  muted = false,
}: AchievementBadgeProps) {
  const palette = useThemePalette();
  const size = compact ? 44 : 60;
  const fontSize = compact ? 22 : 30;
  const icon = achievement.icon || resolveDefaultIcon(achievement.code, achievement.category);

  return (
    <View style={[styles.container, { width: compact ? 64 : 84 }]}>
      <View
        style={[
          styles.badge,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            backgroundColor: muted
              ? withAlpha(palette.collectorSurfaceAlt, 0.6)
              : withAlpha(palette.collectorAccent, 0.15),
            borderColor: muted
              ? withAlpha(palette.collectorBorderSoft, 0.5)
              : withAlpha(palette.collectorAccent, 0.55),
            opacity: muted ? 0.5 : 1,
          },
        ]}
      >
        <Text style={[styles.icon, { fontSize }]}>{icon}</Text>
      </View>
      {showLabel ? (
        <Text
          numberOfLines={2}
          style={[
            styles.label,
            {
              color: muted ? palette.collectorTextMeta : palette.collectorTextHeading,
              fontSize: compact ? 10 : 11,
            },
          ]}
        >
          {achievement.name}
        </Text>
      ) : null}
    </View>
  );
}

export const AchievementBadge = memo(AchievementBadgeComponent);

// ─── Component: AchievementCategoryLabel ────────────────────────────────────

interface AchievementCategoryLabelProps {
  achievement: NormalizedAchievement;
}

function AchievementCategoryLabelComponent({ achievement }: AchievementCategoryLabelProps) {
  const palette = useThemePalette();
  const category = achievement.category || 'GENERAL';

  return (
    <View
      style={[
        styles.categoryPill,
        {
          backgroundColor: withAlpha(palette.collectorAccent, 0.12),
          borderColor: withAlpha(palette.collectorAccent, 0.3),
        },
      ]}
    >
      <Text style={[styles.categoryText, { color: palette.collectorAccent }]}>
        {category.replace(/_/g, ' ')}
      </Text>
    </View>
  );
}

export const AchievementCategoryLabel = memo(AchievementCategoryLabelComponent);

// ─── Utils ───────────────────────────────────────────────────────────────────

/**
 * Deduplicate achievements by code, keeping the most recent occurrence.
 * If `markUnlocked` is true, sets `isUnlocked: true` on all entries.
 */
export function dedupeAchievements(
  items: NormalizedAchievement[],
  markUnlocked = false,
): NormalizedAchievement[] {
  const seen = new Map<string, NormalizedAchievement>();
  for (const item of items) {
    const normalized = normalizeAchievement(item, markUnlocked);
    const existing = seen.get(normalized.code);
    if (!existing) {
      seen.set(normalized.code, normalized);
    } else {
      // Keep latest obtainedAt
      const existingDate = existing.obtainedAt ? new Date(existing.obtainedAt).getTime() : 0;
      const newDate = normalized.obtainedAt ? new Date(normalized.obtainedAt).getTime() : 0;
      if (newDate > existingDate) {
        seen.set(normalized.code, normalized);
      }
    }
  }
  return Array.from(seen.values());
}

/**
 * Extract the primary display badges from a user's unlocked list.
 * Returns:
 *   - `pioneer`: the PIONEER/EARLY_ADOPTER badge if present
 *   - `featured`: up to 6 badges sorted by xpReward desc
 */
export function getPrimaryProfileBadges(unlocked: NormalizedAchievement[]): {
  pioneer: NormalizedAchievement | null;
  featured: NormalizedAchievement[];
} {
  const PIONEER_CODES = new Set(['PIONEER', 'EARLY_ADOPTER', 'FOUNDER', 'BETA_TESTER']);
  const pioneer =
    unlocked.find((a) => PIONEER_CODES.has(a.code.toUpperCase())) ?? null;

  const featured = [...unlocked]
    .sort((a, b) => b.xpReward - a.xpReward)
    .slice(0, 6);

  return { pioneer, featured };
}

// ─── Internal helpers ────────────────────────────────────────────────────────

function normalizeAchievement(
  item: NormalizedAchievement,
  markUnlocked: boolean,
): NormalizedAchievement {
  return {
    ...item,
    id: item.id ?? item.code,
    isUnlocked: markUnlocked ? true : (item.isUnlocked ?? false),
  };
}

const CATEGORY_ICONS: Record<string, string> = {
  PIONEER: '🚀',
  EARLY_ADOPTER: '⭐',
  FOUNDER: '🏆',
  BETA_TESTER: '🧪',
  COLLECTOR: '🗂️',
  TRADER: '🔄',
  SOCIAL: '🤝',
  WIKI: '📖',
  ACHIEVEMENT: '🎖️',
  GENERAL: '🏅',
};

function resolveDefaultIcon(code: string, category?: string | null): string {
  const upper = code.toUpperCase();
  if (CATEGORY_ICONS[upper]) return CATEGORY_ICONS[upper];
  const cat = (category || '').toUpperCase();
  return CATEGORY_ICONS[cat] ?? '🏅';
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
    gap: 4,
  },
  badge: {
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    textAlign: 'center',
  },
  label: {
    textAlign: 'center',
    fontWeight: '600',
    lineHeight: 13,
  },
  categoryPill: {
    alignSelf: 'flex-start',
    borderWidth: 1,
    borderRadius: 6,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  categoryText: {
    fontSize: 10,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
});
