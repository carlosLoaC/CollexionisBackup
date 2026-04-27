import type { Config } from "tailwindcss"

const config: Config = {
  darkMode: ["class"],

  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./pages/**/*.{ts,tsx}",
    "./src/**/*.{ts,tsx}",
  ],

  theme: {
    container: {
      center: true,
      padding: "2rem",
      screens: {
        "2xl": "1400px",
      },
    },

    extend: {
      /* ============================================================
       * COLORS
       * ============================================================
       * All colors are sourced from design tokens (--cx-*)
       */

      colors: {
        /* ---------- Surfaces ---------- */
        background: "hsl(var(--cx-background))",
        surface: "hsl(var(--cx-surface))",
        "surface-alt": "hsl(var(--cx-surface-alt))",
        card: "hsl(var(--cx-card))",
        border: "hsl(var(--cx-border))",

        /* ---------- Text ---------- */
        primary: "hsl(var(--cx-text-primary))",
        secondary: "hsl(var(--cx-text-secondary))",
        muted: "hsl(var(--cx-text-muted))",
        inverse: "hsl(var(--cx-text-inverse))",

        /* ---------- Brand scales ---------- */
        brand: {
          primary: {
            50: "hsl(var(--cx-primary-50))",
            100: "hsl(var(--cx-primary-100))",
            200: "hsl(var(--cx-primary-200))",
            300: "hsl(var(--cx-primary-300))",
            400: "hsl(var(--cx-primary-400))",
            500: "hsl(var(--cx-primary-500))",
            600: "hsl(var(--cx-primary-600))",
            700: "hsl(var(--cx-primary-700))",
            800: "hsl(var(--cx-primary-800))",
            900: "hsl(var(--cx-primary-900))",
          },

          secondary: {
            50: "hsl(var(--cx-secondary-50))",
            100: "hsl(var(--cx-secondary-100))",
            200: "hsl(var(--cx-secondary-200))",
            300: "hsl(var(--cx-secondary-300))",
            400: "hsl(var(--cx-secondary-400))",
            500: "hsl(var(--cx-secondary-500))",
            600: "hsl(var(--cx-secondary-600))",
            700: "hsl(var(--cx-secondary-700))",
            800: "hsl(var(--cx-secondary-800))",
            900: "hsl(var(--cx-secondary-900))",
          },

          accent: {
            50: "hsl(var(--cx-accent-50))",
            100: "hsl(var(--cx-accent-100))",
            200: "hsl(var(--cx-accent-200))",
            300: "hsl(var(--cx-accent-300))",
            400: "hsl(var(--cx-accent-400))",
            500: "hsl(var(--cx-accent-500))",
            600: "hsl(var(--cx-accent-600))",
            700: "hsl(var(--cx-accent-700))",
            800: "hsl(var(--cx-accent-800))",
            900: "hsl(var(--cx-accent-900))",
          },
        },

        /* ---------- States ---------- */
        success: "hsl(var(--cx-success))",
        warning: "hsl(var(--cx-warning))",
        error: "hsl(var(--cx-error))",
        info: "hsl(var(--cx-info))",

        /* ---------- Component UI semantics ---------- */
        ui: {
          card: {
            top: "hsl(var(--cx-ui-card-bg-top))",
            bottom: "hsl(var(--cx-ui-card-bg-bottom))",
            border: "hsl(var(--cx-ui-card-border))",
            borderSoft: "hsl(var(--cx-ui-card-border-soft))",
            glow: "hsl(var(--cx-ui-card-glow))",
            overlay: "hsl(var(--cx-ui-card-overlay))",
          },
          badge: {
            bg: "hsl(var(--cx-ui-badge-bg))",
            text: "hsl(var(--cx-ui-badge-text))",
            border: "hsl(var(--cx-ui-badge-border))",
            accentText: "hsl(var(--cx-ui-badge-accent-text))",
          },
          text: {
            title: "hsl(var(--cx-ui-title))",
            meta: "hsl(var(--cx-ui-meta))",
            subtle: "hsl(var(--cx-ui-subtle))",
          },
          button: {
            bg: "hsl(var(--cx-ui-button-bg))",
            hover: "hsl(var(--cx-ui-button-hover))",
            border: "hsl(var(--cx-ui-button-border))",
          },
          cta: {
            bg: "hsl(var(--cx-ui-cta-bg))",
            text: "hsl(var(--cx-ui-cta-text))",
            border: "hsl(var(--cx-ui-cta-border))",
          },
          progress: {
            track: "hsl(var(--cx-ui-progress-track))",
            start: "hsl(var(--cx-ui-progress-start))",
            end: "hsl(var(--cx-ui-progress-end))",
          },
          list: {
            bg: "hsl(var(--cx-ui-list-bg))",
            hover: "hsl(var(--cx-ui-list-hover))",
            border: "hsl(var(--cx-ui-list-border))",
            chipBg: "hsl(var(--cx-ui-list-chip-bg))",
            chipText: "hsl(var(--cx-ui-list-chip-text))",
          },
          check: {
            onBg: "hsl(var(--cx-ui-check-on-bg))",
            onText: "hsl(var(--cx-ui-check-on-text))",
            onBorder: "hsl(var(--cx-ui-check-on-border))",
            onRing: "hsl(var(--cx-ui-check-on-ring))",
            offBg: "hsl(var(--cx-ui-check-off-bg))",
            offText: "hsl(var(--cx-ui-check-off-text))",
            offBorder: "hsl(var(--cx-ui-check-off-border))",
            hoverBg: "hsl(var(--cx-ui-check-hover-bg))",
            hoverBorder: "hsl(var(--cx-ui-check-hover-border))",
            counterBg: "hsl(var(--cx-ui-check-counter-bg))",
            counterText: "hsl(var(--cx-ui-check-counter-text))",
            counterBorder: "hsl(var(--cx-ui-check-counter-border))",
          },
        },
      },

      /* ============================================================
       * BORDER RADIUS
       * ============================================================
       */

      borderRadius: {
        none: "0",
        sm: "0.25rem",
        md: "0.5rem",
        lg: "0.75rem",
        xl: "1rem",
        "2xl": "1.5rem",
        full: "9999px",
      },

      /* ============================================================
       * SHADOWS (optional, safe defaults)
       * ============================================================
       */

      boxShadow: {
        sm: "0 1px 2px rgba(0,0,0,0.05)",
        md: "0 4px 6px rgba(0,0,0,0.1)",
        lg: "0 10px 15px rgba(0,0,0,0.15)",
      },

      /* ============================================================
       * RING
       * ============================================================
       */

      ringColor: {
        focus: "hsl(var(--cx-focus))",
      },

      /* ============================================================
       * ANIMATIONS
       * ============================================================
       */

      keyframes: {
        "glow-pulse": {
          "0%, 100%": {
            boxShadow:
              "0 0 5px hsl(var(--cx-accent-500)), 0 0 10px hsl(var(--cx-accent-500)), 0 0 20px hsl(var(--cx-accent-500))",
            borderColor: "hsl(var(--cx-accent-500))",
          },
          "50%": {
            boxShadow:
              "0 0 10px hsl(var(--cx-accent-600)), 0 0 20px hsl(var(--cx-accent-600)), 0 0 30px hsl(var(--cx-accent-600))",
            borderColor: "hsl(var(--cx-accent-600))",
          },
        },
      },

      animation: {
        "glow-pulse": "glow-pulse 2s ease-in-out infinite",
      },
    },
  },

  plugins: [require("tailwindcss-animate")],
}

export default config
