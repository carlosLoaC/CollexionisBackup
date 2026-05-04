/**
 * Collexionis Motion System — single source of truth for all brand
 * transitions. Tuning these values changes the entire launch choreography
 * coherently; no file hard-codes its own durations.
 *
 * Design philosophy (japanese ma + western luxury timing):
 *   - Entrances: 520–640ms, ease-out cubic.
 *   - Morphs: 720–840ms, ease-in-out cubic.
 *   - Crossfades: 280–360ms, ease-out cubic.
 *   - Negative space (delays): express intent, never accidental.
 */

export const MOTION = {
	/** Black → theme background reveal during splash exit. Long, gentle
	 *  sinus curve so no edge is visible. Runs in parallel with the morph
	 *  but extends slightly past its end. */
	THEME_REVEAL_MS: 1700,

	/** Logo + wordmark continuous scale/translate to BrandLockup anchor. */
	MORPH_MS: 980,

	/** Root overlay crossfade after morph (splash → live BrandLockup). */
	OVERLAY_FADE_MS: 360,

	/** Stagger step between each splash element (logo → title → tagline). */
	STAGGER_STEP_MS: 240,

	/** Splash intro — logo fade/scale. */
	INTRO_MARK_MS: 720,
	/** Splash intro — title fade + translateY. */
	INTRO_TITLE_MS: 700,
	/** Splash intro — tagline wipe + translateX. */
	INTRO_TAGLINE_MS: 920,

	/** Legacy compat (kept so other files keep compiling). */
	INTRO_LOCKUP_DELAY_MS: 80,
	INTRO_LOCKUP_MS: 560,
	INTRO_TITLE_DELAY_MS: 320,
	INTRO_LOGO_SPRING: { tension: 56, friction: 10 } as const,

	/** Hold after intro completes before morph can start. Equals the
	 *  total stagger timeline so the user reads the composition before
	 *  it scales down to the home anchor. */
	INTRO_HOLD_MS: 520,

	/** Legacy — no longer drives ScreenBackground, kept for compat. */
	GLOW_FADE_MS: 0,
	GLOW_FADE_DELAY_MS: 0,
	LOCKUP_AUX_DELAY_MS: 560,
	LOCKUP_AUX_MS: 520,

	/** Main (login) container fade + rise on first mount. */
	LOGIN_APPEAR_MS: 560,

	/** One-shot shimmer sweep across the wordmark after the intro. */
	SHIMMER_DELAY_MS: 2400,
	SHIMMER_MS: 1100,

	/**
	 * Global shimmer intensity multiplier.
	 * 1.0 = current reference, <1 subtler, >1 stronger.
	 */
	SHIMMER_INTENSITY: 0.75,
} as const;
