/**
 * COLLEXIONIS OFFICIAL COLOR PALETTE - MOBILE
 * ============================================
 * Premium brand color system aligned with web platform
 *
 * Design Principles:
 * - Sophisticated, calm, premium, timeless
 * - Consistent with web design system
 * - Theme: petrolio
 */

import { Themes, UiSemanticThemes, type ColorScale, type ThemePalette } from '@collexionis/lib';
import { Platform } from 'react-native';

/**
 * BRAND THEME (Default Dark) - Sophisticated Premium
 */
const toHsl = (value: string) => `hsl(${value.trim().split(/\s+/).join(', ')})`;

export const withAlpha = (color: string, alpha: number) => {
  if (typeof color !== 'string') return color;
  if (color.startsWith('hsl(')) {
    return color.replace('hsl(', 'hsla(').replace(')', `, ${Math.max(0, Math.min(1, alpha))})`);
  }
  return color;
};

type CanonicalMobileTokens = {
  [K in keyof ColorScale]: string;
};

type MobilePalette = CanonicalMobileTokens & {
  midnightBlue: string;
  emeraldNight: string;
  ivoryWhite: string;
  pastelGold: string;
  obsidianBlack: string;
  slateNavy: string;
  steelGray: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  actionBlue: string;
  actionBlueSoft: string;
  emeraldAccent: string;
  emeraldSoft: string;
  accentGold: string;
  text: string;
  tint: string;
  icon: string;
  tabIconDefault: string;
  tabIconSelected: string;
  uiCardBgTop: string;
  uiCardBgBottom: string;
  uiCardBorder: string;
  uiCardBorderSoft: string;
  uiCardGlow: string;
  uiCardOverlay: string;
  uiBadgeBg: string;
  uiBadgeBorder: string;
  uiBadgeAccentText: string;
  uiMeta: string;
  uiSubtle: string;
  uiCtaBorder: string;
  uiProgressTrack: string;
  uiProgressStart: string;
  uiProgressEnd: string;
  uiListBg: string;
  uiListHover: string;
  uiListBorder: string;
  uiListChipBg: string;
  uiListChipText: string;
  collectorSurface: string;
  collectorSurfaceAlt: string;
  collectorSurfaceSoft: string;
  collectorBorderStrong: string;
  collectorBorderSoft: string;
  collectorTextHeading: string;
  collectorTextBody: string;
  collectorTextMeta: string;
  collectorAccent: string;
  collectorSuccess: string;
  collectorDanger: string;
  collectorShadow: string;
};

const mapPalette = (theme: ThemePalette): MobilePalette => {
  const semantic = UiSemanticThemes[(theme.name as keyof typeof UiSemanticThemes) || 'petrolio'] || UiSemanticThemes.petrolio;
  const listSurface = toHsl(semantic.uiListBg);

  const tokens: CanonicalMobileTokens = {
    background: toHsl(theme.tokens.background),
    foreground: toHsl(theme.tokens.foreground),
    card: listSurface,
    cardForeground: toHsl(theme.tokens.cardForeground),
    border: toHsl(theme.tokens.border),
    input: toHsl(theme.tokens.input),
    ring: toHsl(theme.tokens.ring),
    primary: toHsl(theme.tokens.primary),
    primaryForeground: toHsl(theme.tokens.primaryForeground),
    secondary: toHsl(theme.tokens.secondary),
    secondaryForeground: toHsl(theme.tokens.secondaryForeground),
    accent: toHsl(theme.tokens.accent),
    accentForeground: toHsl(theme.tokens.accentForeground),
    muted: toHsl(theme.tokens.muted),
    mutedForeground: toHsl(theme.tokens.mutedForeground),
    destructive: toHsl(theme.tokens.destructive),
    destructiveForeground: toHsl(theme.tokens.destructiveForeground),
  };

  return {
    ...tokens,

    midnightBlue: tokens.background,
    emeraldNight: tokens.background,
    ivoryWhite: tokens.foreground,
    pastelGold: tokens.accent,

    obsidianBlack: tokens.background,
    slateNavy: tokens.muted,
    steelGray: tokens.border,

    textPrimary: tokens.foreground,
    textSecondary: tokens.mutedForeground,
    textMuted: tokens.mutedForeground,

    actionBlue: tokens.primary,
    actionBlueSoft: tokens.secondary,
    emeraldAccent: tokens.primary,
    emeraldSoft: tokens.secondary,
    accentGold: tokens.accent,

    text: tokens.foreground,
    tint: tokens.accent,
    icon: tokens.mutedForeground,
    tabIconDefault: tokens.mutedForeground,
    tabIconSelected: tokens.accent,

    uiCardBgTop: toHsl(semantic.uiCardBgTop),
    uiCardBgBottom: toHsl(semantic.uiCardBgBottom),
    uiCardBorder: toHsl(semantic.uiCardBorder),
    uiCardBorderSoft: toHsl(semantic.uiCardBorderSoft),
    uiCardGlow: toHsl(semantic.uiCardGlow),
    uiCardOverlay: toHsl(semantic.uiCardOverlay),
    uiBadgeBg: toHsl(semantic.uiBadgeBg),
    uiBadgeBorder: toHsl(semantic.uiBadgeBorder),
    uiBadgeAccentText: toHsl(semantic.uiBadgeAccentText),
    uiMeta: toHsl(semantic.uiMeta),
    uiSubtle: toHsl(semantic.uiSubtle),
    uiCtaBorder: toHsl(semantic.uiCtaBorder),
    uiProgressTrack: toHsl(semantic.uiProgressTrack),
    uiProgressStart: toHsl(semantic.uiProgressStart),
    uiProgressEnd: toHsl(semantic.uiProgressEnd),
    uiListBg: toHsl(semantic.uiListBg),
    uiListHover: toHsl(semantic.uiListHover),
    uiListBorder: toHsl(semantic.uiListBorder),
    uiListChipBg: toHsl(semantic.uiListChipBg),
    uiListChipText: toHsl(semantic.uiListChipText),
    collectorSurface: withAlpha(tokens.card, 0.92),
    collectorSurfaceAlt: withAlpha(tokens.card, 0.84),
    collectorSurfaceSoft: withAlpha(tokens.card, 0.68),
    collectorBorderStrong: withAlpha(tokens.border, 0.95),
    collectorBorderSoft: withAlpha(tokens.border, 0.58),
    collectorTextHeading: tokens.foreground,
    collectorTextBody: withAlpha(tokens.foreground, 0.92),
    collectorTextMeta: tokens.mutedForeground,
    collectorAccent: tokens.accent,
    collectorSuccess: toHsl(theme.tokens.primary),
    collectorDanger: toHsl(theme.tokens.destructive),
    collectorShadow: withAlpha(tokens.background, 0.75),
  };
};

const PetrolioColors = mapPalette(Themes.petrolio);
const AmatistaColors = mapPalette(Themes.amatista);
const DarkColors = mapPalette(Themes.dark);

/**
 * Export color themes
 */
export const Colors = {
  petrolio: PetrolioColors,
  dark: DarkColors,
  amatista: AmatistaColors,
  brand: PetrolioColors,
};

/**
 * Font families
 */
export const Fonts = Platform.select({
  ios: {
    sans: 'System',
    serif: 'CormorantGaramond_700Bold',
    serifSemiBold: 'CormorantGaramond_600SemiBold',
    rounded: 'ui-rounded',
    mono: 'ui-monospace',
  },
  android: {
    sans: 'Roboto',
    serif: 'CormorantGaramond_700Bold',
    serifSemiBold: 'CormorantGaramond_600SemiBold',
    rounded: 'normal',
    mono: 'monospace',
  },
  default: {
    sans: 'System',
    serif: 'CormorantGaramond_700Bold',
    serifSemiBold: 'CormorantGaramond_600SemiBold',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    serif: "'Cormorant Garamond', Georgia, 'Times New Roman', serif",
    serifSemiBold: "'Cormorant Garamond', Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', sans-serif",
    mono: "'SF Mono', 'Consolas', 'Monaco', monospace",
  },
});

/**
 * Spacing scale (matches web Tailwind)
 */
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 16,
  lg: 24,
  xl: 32,
  '2xl': 48,
  '3xl': 64,
};

/**
 * Border radius
 */
export const BorderRadius = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
  full: 9999,
};

/**
 * Shared motion timings for collector UX transitions.
 */
export const UxTiming = {
  progressRevealBaseMs: 880,
} as const;

