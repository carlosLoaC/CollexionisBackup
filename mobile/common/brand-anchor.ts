/**
 * Brand anchor — single source of truth for the Collexionis monogram
 * position and size across the splash transition and the login screen.
 *
 * Both BrandLaunchScreen (as morph target) and Main.tsx BrandLockup
 * (as real render position) consume this so the splash→home transition
 * lands pixel-perfect, without flashes or jumps.
 */

import { computeIntegratedBrandMarkSize } from './brand-lockup-metrics';

export type BrandAnchor = {
	/** Horizontal center of the monogram in px (screen coords). */
	centerX: number;
	/** Vertical center of the monogram in px (screen coords). */
	centerY: number;
	/** Monogram (mark) side length in px. */
	markSize: number;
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
	const markSize = computeIntegratedBrandMarkSize(width);
	const deviceYOffset = width <= 360 ? 24 : width <= 390 ? 18 : width <= 430 ? 12 : 8;

	// Must mirror Main.tsx ui.topPadding (contentTopInset).
	const contentTopInset = clamp(Math.round(topInset * 0.45 + safeHeight * 0.062) + deviceYOffset, 52, 122);

	const centerX = width / 2;
	const centerY = topInset + contentTopInset + markSize / 2;

	return {
		centerX,
		centerY,
		markSize,
		screenWidth: width,
		screenHeight: height,
	};
}
