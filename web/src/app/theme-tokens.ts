import { Themes, UiSemanticThemes, type ThemeName } from '@collexionis/lib';

type ThemeClass = ThemeName;

const ORDERED_THEMES: ThemeClass[] = ['petrolio', 'amatista', 'dark', 'light'];

function line(name: string, value: string): string {
  return `  --cx-${name}: ${value};`;
}

function scales(prefix: string, value: string): string[] {
  return Array.from({ length: 10 }, (_, i) => line(`${prefix}-${i * 100 === 0 ? 50 : i * 100}`, value));
}

function buildThemeBlock(themeName: ThemeClass): string {
  const palette = Themes[themeName];
  const ui = UiSemanticThemes[themeName];
  const t = palette.tokens;

  const rows: string[] = [];

  rows.push(line('background', t.background));
  rows.push(line('surface', t.card));
  rows.push(line('surface-alt', t.muted));
  rows.push(line('card', t.card));
  rows.push(line('border', t.border));
  rows.push(line('input', t.input));
  rows.push(line('ring', t.ring));

  rows.push(line('text-primary', t.foreground));
  rows.push(line('text-secondary', t.mutedForeground));
  rows.push(line('text-muted', t.mutedForeground));
  rows.push(line('text-inverse', t.primaryForeground));

  rows.push(line('primary', t.primary));
  rows.push(line('primary-foreground', t.primaryForeground));
  rows.push(line('secondary', t.secondary));
  rows.push(line('secondary-foreground', t.secondaryForeground));
  rows.push(line('accent', t.accent));
  rows.push(line('accent-foreground', t.accentForeground));

  rows.push(line('muted', t.muted));
  rows.push(line('muted-foreground', t.mutedForeground));

  rows.push(line('destructive', t.destructive));
  rows.push(line('destructive-foreground', t.destructiveForeground));

  rows.push(line('success', t.secondary));
  rows.push(line('warning', t.accent));
  rows.push(line('error', t.destructive));
  rows.push(line('info', t.primary));
  rows.push(line('focus', t.ring));

  rows.push(line('ui-card-bg-top', ui.uiCardBgTop));
  rows.push(line('ui-card-bg-bottom', ui.uiCardBgBottom));
  rows.push(line('ui-card-border', ui.uiCardBorder));
  rows.push(line('ui-card-border-soft', ui.uiCardBorderSoft));
  rows.push(line('ui-card-glow', ui.uiCardGlow));
  rows.push(line('ui-card-overlay', ui.uiCardOverlay));

  rows.push(line('ui-badge-bg', ui.uiBadgeBg));
  rows.push(line('ui-badge-text', t.foreground));
  rows.push(line('ui-badge-border', ui.uiBadgeBorder));
  rows.push(line('ui-badge-accent-text', ui.uiBadgeAccentText));

  rows.push(line('ui-title', t.foreground));
  rows.push(line('ui-meta', ui.uiMeta));
  rows.push(line('ui-subtle', ui.uiSubtle));

  rows.push(line('ui-button-bg', t.card));
  rows.push(line('ui-button-hover', t.muted));
  rows.push(line('ui-button-border', t.border));

  rows.push(line('ui-cta-bg', t.accent));
  rows.push(line('ui-cta-text', t.accentForeground));
  rows.push(line('ui-cta-border', ui.uiCtaBorder));

  rows.push(line('ui-progress-track', ui.uiProgressTrack));
  rows.push(line('ui-progress-start', ui.uiProgressStart));
  rows.push(line('ui-progress-end', ui.uiProgressEnd));

  rows.push(line('ui-list-bg', ui.uiListBg));
  rows.push(line('ui-list-hover', ui.uiListHover));
  rows.push(line('ui-list-border', ui.uiListBorder));
  rows.push(line('ui-list-chip-bg', ui.uiListChipBg));
  rows.push(line('ui-list-chip-text', ui.uiListChipText));

  rows.push(line('ui-check-on-bg', t.accent));
  rows.push(line('ui-check-on-text', t.accentForeground));
  rows.push(line('ui-check-on-border', ui.uiCtaBorder));
  rows.push(line('ui-check-on-ring', t.ring));
  rows.push(line('ui-check-off-bg', t.muted));
  rows.push(line('ui-check-off-text', ui.uiListChipText));
  rows.push(line('ui-check-off-border', t.border));
  rows.push(line('ui-check-hover-bg', ui.uiListHover));
  rows.push(line('ui-check-hover-border', ui.uiCtaBorder));
  rows.push(line('ui-check-counter-bg', t.card));
  rows.push(line('ui-check-counter-text', t.accent));
  rows.push(line('ui-check-counter-border', ui.uiCtaBorder));

  rows.push(...scales('primary', t.primary));
  rows.push(...scales('secondary', t.secondary));
  rows.push(...scales('accent', t.accent));

  const selector = themeName === 'petrolio' ? ':root, .petrolio' : `.${themeName}`;
  return `${selector} {\n${rows.join('\n')}\n}`;
}

export function buildThemeTokensCss(): string {
  return ORDERED_THEMES.map(buildThemeBlock).join('\n\n');
}
