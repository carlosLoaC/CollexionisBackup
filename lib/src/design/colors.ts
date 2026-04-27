// src/design/colors.ts

export type ColorScale = {
  background: string
  foreground: string

  card: string
  cardForeground: string

  border: string
  input: string
  ring: string

  primary: string
  primaryForeground: string

  secondary: string
  secondaryForeground: string

  accent: string
  accentForeground: string

  muted: string
  mutedForeground: string

  destructive: string
  destructiveForeground: string
}

export type ThemePalette = {
  name: string
  tokens: ColorScale
}

/* ------------------------------------------------------------------ */
/* PETROLIO — Brand Core (OBLIGATORIA)                                 */
/* Nocturna, patrimonial, confianza, tesoro                           */
/* ------------------------------------------------------------------ */
export const PetrolioPalette: ThemePalette = {
  name: 'petrolio',
  tokens: {
    background: '194 68% 14%',
    foreground: '40 26% 93%',

    card: '220 60% 10%',
    cardForeground: '40 26% 93%',

    border: '279 10% 53%',
    input: '279 10% 53%',
    ring: '47 55% 78%',

    primary: '40 26% 93%',
    primaryForeground: '194 68% 14%',

    secondary: '279 10% 53%',
    secondaryForeground: '40 26% 93%',

    accent: '47 55% 78%',
    accentForeground: '220 60% 10%',

    muted: '220 60% 10%',
    mutedForeground: '40 26% 93%',

    destructive: '279 10% 53%',
    destructiveForeground: '40 26% 93%',
  },
}

/* ------------------------------------------------------------------ */
/* AMATISTA — Brand Premium Alternative                                */
/* Intelectual, lujo, misterio, coleccionista avanzado                 */
/* MISMA SEMÁNTICA QUE PETROLIO                                        */
/* ------------------------------------------------------------------ */
export const AmatistaPalette: ThemePalette = {
  name: 'amatista',
  tokens: {
    background: '262 36% 7%',
    foreground: '260 18% 92%',

    card: '264 32% 11%',
    cardForeground: '260 18% 90%',

    border: '268 18% 28%',
    input: '268 18% 28%',
    ring: '270 70% 58%',

    primary: '270 70% 58%',
    primaryForeground: '270 100% 97%',

    secondary: '285 40% 42%',
    secondaryForeground: '270 32% 92%',

    accent: '310 70% 62%',
    accentForeground: '270 100% 97%',

    muted: '258 24% 16%',
    mutedForeground: '260 18% 72%',

    destructive: '0 62% 48%',
    destructiveForeground: '0 0% 98%',
  },
}

/* ------------------------------------------------------------------ */
/* INDUSTRY DARK — Neutral Standard                                    */
/* Radix / shadcn compatible                                           */
/* ------------------------------------------------------------------ */
export const DarkPalette: ThemePalette = {
  name: 'dark',
  tokens: {
    background: '240 10% 4%',
    foreground: '0 0% 98%',

    card: '240 10% 7%',
    cardForeground: '0 0% 96%',

    border: '240 4% 18%',
    input: '240 4% 18%',
    ring: '240 5% 64%',

    primary: '0 0% 98%',
    primaryForeground: '240 6% 10%',

    secondary: '240 4% 16%',
    secondaryForeground: '0 0% 98%',

    accent: '210 24% 82%',
    accentForeground: '240 6% 10%',

    muted: '240 4% 16%',
    mutedForeground: '240 5% 64%',

    destructive: '0 62% 48%',
    destructiveForeground: '0 0% 98%',
  },
}

/* ------------------------------------------------------------------ */
/* INDUSTRY LIGHT — Neutral Standard                                   */
/* Radix / shadcn compatible                                           */
/* ------------------------------------------------------------------ */
export const LightPalette: ThemePalette = {
  name: 'light',
  tokens: {
    background: '0 0% 100%',
    foreground: '240 10% 4%',

    card: '0 0% 100%',
    cardForeground: '240 10% 4%',

    border: '240 6% 90%',
    input: '240 6% 90%',
    ring: '240 5% 64%',

    primary: '240 6% 10%',
    primaryForeground: '0 0% 98%',

    secondary: '215 32% 30%',
    secondaryForeground: '0 0% 98%',

    accent: '190 45% 38%',
    accentForeground: '0 0% 98%',

    muted: '240 5% 96%',
    mutedForeground: '240 4% 46%',

    destructive: '0 62% 48%',
    destructiveForeground: '0 0% 98%',
  },
}

/* ------------------------------------------------------------------ */
/* EXPORT MAP                                                          */
/* ------------------------------------------------------------------ */
export const Themes = {
  petrolio: PetrolioPalette,
  amatista: AmatistaPalette,
  dark: DarkPalette,
  light: LightPalette,
} as const

export type ThemeName = keyof typeof Themes
