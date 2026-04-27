/**
 * COLLEXIONIS DESIGN SYSTEM
 * =========================
 * Single public entrypoint for all design tokens.
 *
 * This file defines the stable API consumed by:
 * - Web
 * - Mobile
 * - Design tools
 *
 * Internal structure may evolve.
 * This contract MUST remain stable.
 */

/* ============================================================================
 * COLOR SYSTEM
 * ============================================================================
 * Source of truth: ./colors
 */

export {
    Themes
} from "./colors";

export {
    UiSemanticThemes
} from "./ui-semantic";

export type {
    ColorScale, ThemeName, ThemePalette
} from "./colors";

export type {
    UiSemanticTokens
} from "./ui-semantic";

/* ============================================================================
 * TYPOGRAPHY
 * ============================================================================
 */

export const Typography = {
  fontFamily: {
    sans: "'Inter', 'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    heading:
      "'Plus Jakarta Sans', 'Inter', system-ui, -apple-system, sans-serif",
    mono: "'SF Mono', 'Consolas', 'Monaco', monospace",
  },

  fontSize: {
    xs: "0.75rem",
    sm: "0.875rem",
    base: "1rem",
    lg: "1.125rem",
    xl: "1.25rem",
    "2xl": "1.5rem",
    "3xl": "1.875rem",
    "4xl": "2.25rem",
    "5xl": "3rem",
  },

  fontWeight: {
    normal: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
  },

  lineHeight: {
    tight: 1.25,
    normal: 1.5,
    relaxed: 1.75,
  },

  letterSpacing: {
    tight: "-0.01em",
    normal: "0",
    wide: "0.01em",
  },
} as const;

/* ============================================================================
 * SPACING
 * ============================================================================
 */

export const Spacing = {
  0: "0px",
  1: "0.25rem",
  2: "0.5rem",
  3: "0.75rem",
  4: "1rem",
  5: "1.25rem",
  6: "1.5rem",
  8: "2rem",
  10: "2.5rem",
  12: "3rem",
  16: "4rem",
  20: "5rem",
  24: "6rem",
} as const;

/* ============================================================================
 * BORDER RADIUS
 * ============================================================================
 */

export const BorderRadius = {
  none: "0",
  sm: "0.25rem",
  md: "0.5rem",
  lg: "0.75rem",
  xl: "1rem",
  "2xl": "1.5rem",
  full: "9999px",
} as const;

/* ============================================================================
 * SHADOWS
 * ============================================================================
 */

export const Shadows = {
  none: "none",
  sm: "0 1px 2px 0 rgba(0, 0, 0, 0.05)",
  md: "0 4px 6px -1px rgba(0, 0, 0, 0.1)",
  lg: "0 10px 15px -3px rgba(0, 0, 0, 0.1)",
  xl: "0 20px 25px -5px rgba(0, 0, 0, 0.1)",
  "2xl": "0 25px 50px -12px rgba(0, 0, 0, 0.25)",
} as const;

/* ============================================================================
 * Z-INDEX
 * ============================================================================
 */

export const ZIndex = {
  base: 0,
  dropdown: 1000,
  sticky: 1020,
  fixed: 1030,
  modalBackdrop: 1040,
  modal: 1050,
  popover: 1060,
  tooltip: 1070,
} as const;

/* ============================================================================
 * BREAKPOINTS
 * ============================================================================
 */

export const Breakpoints = {
  sm: "640px",
  md: "768px",
  lg: "1024px",
  xl: "1280px",
  "2xl": "1536px",
} as const;
