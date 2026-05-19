import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { ActivityIndicator, Pressable, StyleProp, StyleSheet, Text, ViewStyle } from 'react-native';
import { Fonts, withAlpha } from '@/constants/globals';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { DANGER_RED } from './ConfirmDialog';

export type ActionPillVariant =
  | 'wiki-outline'
  | 'move-filled'
  | 'gift-outline'
  | 'report-filled'
  | 'danger-filled'
  | 'gold-filled'
  | 'accent-filled'
  | 'danger-soft'
  | 'neutral-outline';

type TokenSet = {
  border: string;
  bg: string;
  bgPressed: string;
  icon: string;
  text: string;
  chevron: string;
};

export interface ActionPillButtonProps {
  label: string;
  icon: React.ComponentProps<typeof Ionicons>['name'];
  onPress?: () => void;
  busy?: boolean;
  disabled?: boolean;
  variant: ActionPillVariant;
  showChevron?: boolean;
  size?: 'md' | 'sm';
  style?: StyleProp<ViewStyle>;
}

function tokensFor(variant: ActionPillVariant, palette: ReturnType<typeof useThemePalette>): TokenSet {
  switch (variant) {
    case 'wiki-outline':
      return {
        border: withAlpha(palette.collectorBorderSoft, 0.4),
        bg: withAlpha(palette.collectorBorderSoft, 0.08),
        bgPressed: withAlpha(palette.collectorBorderSoft, 0.18),
        icon: palette.pastelGold,
        text: palette.pastelGold,
        chevron: withAlpha(palette.pastelGold, 0.7),
      };
    case 'move-filled':
      return {
        border: palette.pastelGold,
        bg: palette.pastelGold,
        bgPressed: withAlpha(palette.pastelGold, 0.85),
        icon: palette.background,
        text: palette.background,
        chevron: withAlpha(palette.background, 0.85),
      };
    case 'gift-outline':
      return {
        border: withAlpha(palette.collectorBorderSoft, 0.4),
        bg: withAlpha(palette.collectorBorderSoft, 0.08),
        bgPressed: withAlpha(palette.collectorBorderSoft, 0.18),
        icon: palette.collectorAccent,
        text: palette.collectorAccent,
        chevron: withAlpha(palette.collectorAccent, 0.7),
      };
    case 'report-filled':
      return {
        border: withAlpha(palette.collectorTextMeta, 0.4),
        bg: withAlpha(palette.collectorTextMeta, 0.18),
        bgPressed: withAlpha(palette.collectorTextMeta, 0.28),
        icon: palette.ivoryWhite,
        text: palette.ivoryWhite,
        chevron: withAlpha(palette.ivoryWhite, 0.7),
      };
    case 'danger-filled':
      return {
        border: DANGER_RED,
        bg: DANGER_RED,
        bgPressed: withAlpha(DANGER_RED, 0.85),
        icon: '#ffffff',
        text: '#ffffff',
        chevron: withAlpha('#ffffff', 0.85),
      };
    case 'gold-filled':
      return {
        border: palette.pastelGold,
        bg: palette.pastelGold,
        bgPressed: withAlpha(palette.pastelGold, 0.85),
        icon: palette.background,
        text: palette.background,
        chevron: withAlpha(palette.background, 0.85),
      };
    case 'accent-filled':
      return {
        border: palette.collectorAccent,
        bg: palette.collectorAccent,
        bgPressed: withAlpha(palette.collectorAccent, 0.85),
        icon: palette.background,
        text: palette.background,
        chevron: withAlpha(palette.background, 0.85),
      };
    case 'danger-soft':
      return {
        border: withAlpha(DANGER_RED, 0.55),
        bg: withAlpha(DANGER_RED, 0.14),
        bgPressed: withAlpha(DANGER_RED, 0.22),
        icon: DANGER_RED,
        text: DANGER_RED,
        chevron: withAlpha(DANGER_RED, 0.85),
      };
    case 'neutral-outline':
    default:
      return {
        border: withAlpha(palette.collectorBorderSoft, 0.5),
        bg: 'transparent',
        bgPressed: withAlpha(palette.collectorBorderSoft, 0.18),
        icon: palette.ivoryWhite,
        text: palette.ivoryWhite,
        chevron: withAlpha(palette.ivoryWhite, 0.7),
      };
  }
}

export const ActionPillButton: React.FC<ActionPillButtonProps> = ({
  label,
  icon,
  onPress,
  busy = false,
  disabled = false,
  variant,
  showChevron = false,
  size = 'md',
  style,
}) => {
  const palette = useThemePalette();
  const tokens = tokensFor(variant, palette);
  const isInactive = disabled || busy || !onPress;

  return (
    <Pressable
      onPress={onPress}
      disabled={isInactive}
      style={({ pressed }: { pressed: boolean }) => [
        styles.base,
        size === 'sm' ? styles.small : styles.medium,
        {
          borderColor: tokens.border,
          backgroundColor: pressed ? tokens.bgPressed : tokens.bg,
          opacity: isInactive ? 0.55 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator size="small" color={tokens.icon} />
      ) : (
        <Ionicons name={icon} size={size === 'sm' ? 14 : 16} color={tokens.icon} />
      )}
      <Text style={[styles.label, size === 'sm' ? styles.labelSm : styles.labelMd, { color: tokens.text }]} numberOfLines={1}>
        {label}
      </Text>
      {showChevron ? <Ionicons name="chevron-forward" size={16} color={tokens.chevron} /> : null}
    </Pressable>
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    borderWidth: 1,
  },
  medium: {
    gap: 8,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  small: {
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
  },
  label: {
    fontFamily: Fonts.serifSemiBold,
    fontWeight: '700',
  },
  labelMd: {
    fontSize: 13,
    letterSpacing: 0.4,
  },
  labelSm: {
    fontSize: 12,
    letterSpacing: 0.3,
  },
});
