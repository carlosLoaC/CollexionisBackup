/**
 * Brand anchor — single source of truth for the Collexionis monogram
 * position and size across the splash transition and the login screen.
 *
 * Both BrandLaunchScreen (as morph target) and Main.tsx BrandLockup
 * (as real render position) consume this so the splash→home transition
 * lands pixel-perfect, without flashes or jumps.
 */

export type BrandAnchor = {
	/** Horizontal center of the monogram in px (screen coords). */
	centerX: number;
	/** Vertical center of the monogram in px (screen coords). */
	centerY: number;
	/** Monogram (mark) side length in px. */
	markSize: number;
	/** Wordmark font size in px. */
	wordmarkSize: number;
	/** Wordmark letter spacing. */
	wordmarkSpacing: number;
	/** Vertical gap between mark bottom and wordmark top. */
	wordmarkOffset: number;
	/** Screen width used for anchor computation. */
	screenWidth: number;
	/** Screen height used for anchor computation. */
	screenHeight: number;
};

type BrandAnchorInput = {
	width: number;
	height: number;
	topInset: number;
	bottomInset: number;
};

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

/**
 * Compute the canonical brand anchor. The formula mirrors the Main.tsx
 * `ui` memo so both places place the lockup at identical coordinates.
 */
export function computeBrandAnchor({ width, height, topInset, bottomInset }: BrandAnchorInput): BrandAnchor {
	const safeHeight = Math.max(height - topInset - bottomInset, 0);
	const verticalScale = clamp(safeHeight / 820, 0.8, 1.18);
	const horizontalScale = clamp(width / 390, 0.84, 1.38);
	const orientationCompression = width > height ? 0.86 : 1;
	const headerScale = clamp(horizontalScale * verticalScale * orientationCompression, 0.66, 1.2);

	const markSize = clamp(Math.round(150 * headerScale), 116, 190);
	// Must mirror BrandLockup locked proportions.
	const wordmarkSize = Math.round(markSize * 0.26);
	const wordmarkSpacing = wordmarkSize * 0.38;
	const wordmarkOffset = Math.round(markSize * -0.06);

	// Must mirror Main.tsx ui.topPadding (contentTopInset).
	const contentTopInset = clamp(Math.round(topInset * 0.78 + safeHeight * 0.065), 30, 96);

	const centerX = width / 2;
	const centerY = topInset + contentTopInset + markSize / 2;

	return {
		centerX,
		centerY,
		markSize,
		wordmarkSize,
		wordmarkSpacing,
		wordmarkOffset,
		screenWidth: width,
		screenHeight: height,
	};
}
