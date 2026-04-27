/**
 * Brand-level depth tokens. Single source of truth for the subtle lift
 * applied to the Collexionis lockup (logo + wordmark + ambient halo).
 *
 * Rationale: one shared shadow keeps the mark and the wordmark in sync
 * so they read as a single floating object instead of two pasted
 * layers. Values are intentionally conservative — premium chrome is
 * "floating on velvet", never "sitting on a drop shadow".
 */
import type { TextStyle, ViewStyle } from 'react-native';

/**
 * Native drop-shadow applied behind the logo mark. Works on iOS via
 * shadow* props and on Android via elevation.
 */
export const BRAND_MARK_SHADOW: ViewStyle = {
	shadowColor: '#000',
	shadowOpacity: 0.25,
	shadowRadius: 10,
	shadowOffset: { width: 0, height: 4 },
	elevation: 6,
};

/**
 * Text-shadow twin used behind the metallic wordmark. The MaskedView
 * itself cannot render textShadow (masks use only alpha), so we stack
 * a faint blurred copy of the glyphs under it.
 */
export const BRAND_WORDMARK_TEXT_SHADOW: Pick<
	TextStyle,
	'textShadowColor' | 'textShadowOffset' | 'textShadowRadius'
> = {
	textShadowColor: 'rgba(0,0,0,0.55)',
	textShadowOffset: { width: 0, height: 2 },
	textShadowRadius: 8,
};

/**
 * Ambient halo tuning. The halo is a radial gradient painted behind
 * the whole lockup that makes it feel seated in the surface without
 * drawing a visible edge. Size is expressed as a multiple of the
 * mark size so it scales from home (small) to launch (large)
 * without new magic numbers.
 */
export const BRAND_HALO = {
	/** Diameter of the halo as a multiple of the mark size. */
	sizeMultiplier: 1.8,
	/** Alpha at the centre of the halo (accent tint). */
	centerAlpha: 0.1,
	/** Home opacity — subdued so it never competes with page content. */
	homeOpacity: 0.6,
	/** Launch opacity — full strength for the splash. */
	launchOpacity: 1,
} as const;
