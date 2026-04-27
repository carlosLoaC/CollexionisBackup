import type { ThemeName } from './colors'

export type UiSemanticTokens = {
  uiCardBgTop: string
  uiCardBgBottom: string
  uiCardBorder: string
  uiCardBorderSoft: string
  uiCardGlow: string
  uiCardOverlay: string
  uiBadgeBg: string
  uiBadgeBorder: string
  uiBadgeAccentText: string
  uiMeta: string
  uiSubtle: string
  uiCtaBorder: string
  uiProgressTrack: string
  uiProgressStart: string
  uiProgressEnd: string
  uiListBg: string
  uiListHover: string
  uiListBorder: string
  uiListChipBg: string
  uiListChipText: string
}

export const UiSemanticThemes: Record<ThemeName, UiSemanticTokens> = {
  petrolio: {
    uiCardBgTop: '214 55% 12%',
    uiCardBgBottom: '220 56% 9%',
    uiCardBorder: '220 24% 31%',
    uiCardBorderSoft: '220 18% 24%',
    uiCardGlow: '47 55% 78%',
    uiCardOverlay: '220 60% 8%',
    uiBadgeBg: '220 54% 10%',
    uiBadgeBorder: '220 22% 30%',
    uiBadgeAccentText: '47 55% 78%',
    uiMeta: '40 20% 78%',
    uiSubtle: '40 16% 66%',
    uiCtaBorder: '47 52% 72%',
    uiProgressTrack: '220 24% 20%',
    uiProgressStart: '47 55% 78%',
    uiProgressEnd: '279 10% 53%',
    uiListBg: '220 52% 10%',
    uiListHover: '220 48% 14%',
    uiListBorder: '220 23% 30%',
    uiListChipBg: '220 28% 16%',
    uiListChipText: '40 20% 82%',
  },
  amatista: {
    uiCardBgTop: '264 34% 13%',
    uiCardBgBottom: '262 34% 10%',
    uiCardBorder: '268 20% 30%',
    uiCardBorderSoft: '268 18% 24%',
    uiCardGlow: '310 70% 62%',
    uiCardOverlay: '262 30% 9%',
    uiBadgeBg: '262 32% 12%',
    uiBadgeBorder: '268 18% 30%',
    uiBadgeAccentText: '310 70% 62%',
    uiMeta: '260 16% 78%',
    uiSubtle: '260 14% 66%',
    uiCtaBorder: '310 66% 56%',
    uiProgressTrack: '262 20% 20%',
    uiProgressStart: '310 70% 62%',
    uiProgressEnd: '270 70% 58%',
    uiListBg: '264 30% 12%',
    uiListHover: '264 30% 16%',
    uiListBorder: '268 18% 30%',
    uiListChipBg: '262 24% 18%',
    uiListChipText: '260 16% 82%',
  },
  dark: {
    uiCardBgTop: '240 10% 8%',
    uiCardBgBottom: '240 10% 6%',
    uiCardBorder: '240 4% 20%',
    uiCardBorderSoft: '240 4% 16%',
    uiCardGlow: '240 5% 64%',
    uiCardOverlay: '240 10% 4%',
    uiBadgeBg: '240 10% 9%',
    uiBadgeBorder: '240 4% 20%',
    uiBadgeAccentText: '0 0% 98%',
    uiMeta: '240 5% 74%',
    uiSubtle: '240 5% 64%',
    uiCtaBorder: '240 5% 84%',
    uiProgressTrack: '240 4% 18%',
    uiProgressStart: '0 0% 98%',
    uiProgressEnd: '240 5% 64%',
    uiListBg: '240 10% 8%',
    uiListHover: '240 10% 11%',
    uiListBorder: '240 4% 20%',
    uiListChipBg: '240 4% 16%',
    uiListChipText: '240 5% 78%',
  },
  light: {
    uiCardBgTop: '210 40% 99%',
    uiCardBgBottom: '210 30% 97%',
    uiCardBorder: '240 6% 88%',
    uiCardBorderSoft: '240 6% 92%',
    uiCardGlow: '190 45% 38%',
    uiCardOverlay: '210 20% 92%',
    uiBadgeBg: '210 32% 96%',
    uiBadgeBorder: '240 6% 88%',
    uiBadgeAccentText: '190 45% 38%',
    uiMeta: '215 14% 38%',
    uiSubtle: '215 16% 46%',
    uiCtaBorder: '190 45% 32%',
    uiProgressTrack: '240 6% 86%',
    uiProgressStart: '190 45% 38%',
    uiProgressEnd: '215 32% 30%',
    uiListBg: '0 0% 100%',
    uiListHover: '210 30% 96%',
    uiListBorder: '240 6% 88%',
    uiListChipBg: '210 30% 94%',
    uiListChipText: '215 24% 28%',
  },
}
