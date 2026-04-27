/**
 * Collexionis Design System
 * CSS Token Generator
 *
 * Convierte THEMES (TypeScript) → tokens.css
 *
 * - Fuente de verdad: colors.ts
 * - Output: CSS variables listas para Web / Tailwind
 * - Soporta múltiples themes
 *
 * Este archivo NO depende del framework.
 */

import { mkdirSync, writeFileSync } from "fs"
import { join } from "path"
import { ColorScale, ThemePalette, Themes } from "./colors"

/* ============================================================
 * CONFIGURACIÓN
 * ============================================================
 */

const OUTPUT_DIR = join(process.cwd(), "web", "styles")
const OUTPUT_FILE = join(OUTPUT_DIR, "tokens.css")

/**
 * Prefijo global de variables CSS
 * Ej: --cx-primary-500
 */
const CSS_PREFIX = "--cx"

/* ============================================================
 * VALIDACIONES
 * ============================================================
 */

function isColorScale(value: unknown): value is ColorScale {
  if (typeof value !== "object" || value === null) return false
  const requiredKeys = [
    "background",
    "foreground",
    "card",
    "cardForeground",
    "border",
    "input",
    "ring",
    "primary",
    "primaryForeground",
    "secondary",
    "secondaryForeground",
    "accent",
    "accentForeground",
    "muted",
    "mutedForeground",
    "destructive",
    "destructiveForeground",
  ]
  return requiredKeys.every((k) => k in (value as Record<string, unknown>))
}

function assertValidTheme(theme: ThemePalette) {
  if (!theme.name) {
    throw new Error("Theme must have a name")
  }

  if (!isColorScale(theme.tokens)) {
    throw new Error(`Theme "${theme.name}" tokens are not valid`)
  }
}

/* ============================================================
 * HELPERS
 * ============================================================
 */

function cssVar(name: string) {
  return `${CSS_PREFIX}-${name}`
}

function cssLine(name: string, value: string) {
  return `  ${cssVar(name)}: ${value};`
}

/* ============================================================
 * EXPORTADOR PRINCIPAL
 * ============================================================
 */

function exportTheme(theme: ThemePalette): string {
  assertValidTheme(theme)

  const lines: string[] = []

  lines.push(`.${`theme-${theme.name}`} {`)

  /* ---------- Brand ---------- */
  lines.push("  /* Brand */")
  lines.push(cssLine("primary", theme.tokens.primary))
  lines.push(cssLine("primary-foreground", theme.tokens.primaryForeground))
  lines.push(cssLine("secondary", theme.tokens.secondary))
  lines.push(cssLine("secondary-foreground", theme.tokens.secondaryForeground))
  lines.push(cssLine("accent", theme.tokens.accent))
  lines.push(cssLine("accent-foreground", theme.tokens.accentForeground))

  /* ---------- Surfaces ---------- */
  lines.push("")
  lines.push("  /* Surfaces */")
  lines.push(cssLine("background", theme.tokens.background))
  lines.push(cssLine("surface", theme.tokens.card))
  lines.push(cssLine("surface-alt", theme.tokens.muted))
  lines.push(cssLine("card", theme.tokens.card))
  lines.push(cssLine("border", theme.tokens.border))

  /* ---------- Text ---------- */
  lines.push("")
  lines.push("  /* Text */")
  lines.push(cssLine("text-primary", theme.tokens.foreground))
  lines.push(cssLine("text-secondary", theme.tokens.mutedForeground))
  lines.push(cssLine("text-muted", theme.tokens.mutedForeground))
  lines.push(cssLine("text-inverse", theme.tokens.primaryForeground))

  /* ---------- States ---------- */
  lines.push("")
  lines.push("  /* States */")
  lines.push(cssLine("success", theme.tokens.secondary))
  lines.push(cssLine("warning", theme.tokens.accent))
  lines.push(cssLine("error", theme.tokens.destructive))
  lines.push(cssLine("info", theme.tokens.primary))

  /* ---------- Interaction ---------- */
  lines.push("")
  lines.push("  /* Interaction */")
  lines.push(cssLine("focus", theme.tokens.ring))
  lines.push(cssLine("overlay", theme.tokens.border))

  lines.push("}")

  return lines.join("\n")
}

/* ============================================================
 * GENERADOR FINAL
 * ============================================================
 */

export function generateCssTokens() {
  mkdirSync(OUTPUT_DIR, { recursive: true })

  const output: string[] = []

  output.push(
    `/**
 * ⚠️ AUTO-GENERATED FILE — DO NOT EDIT
 * Source: lib/src/design/colors.ts
 * Generated: ${new Date().toISOString()}
 */`,
    "",
  )

  /**
   * :root apunta al theme por defecto
   * (el primero del objeto THEMES)
   */
  const [defaultTheme] = Object.values(Themes) as ThemePalette[]

  output.push(":root {")
  output.push(`  /* Default theme → ${defaultTheme.name} */`)
  output.push(`  ${cssVar("theme")}: ${defaultTheme.name};`)
  output.push("}")
  output.push("")

  /* ---------- Themes ---------- */
  for (const theme of Object.values(Themes) as ThemePalette[]) {
    output.push(exportTheme(theme))
    output.push("")
  }

  writeFileSync(OUTPUT_FILE, output.join("\n"), "utf8")

  // Log explícito (útil en CI)
  console.log(
    `✔ CSS tokens generated → ${OUTPUT_FILE}`,
  )
}

/* ============================================================
 * CLI SUPPORT
 * ============================================================
 */

if (require.main === module) {
  generateCssTokens()
}
