const WORDMARK_TRUE_ASPECT = 646 / 50;
const WORDMARK_VIEWPORT_RATIO = 0.94;
const LOGO_X_HEIGHT_RATIO = 0.39;

const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));

export function computeLaunchBrandWordmarkWidth(viewportWidth: number) {
	return clamp(Math.round(viewportWidth * WORDMARK_VIEWPORT_RATIO), 300, 620);
}

export function computeIntegratedBrandMarkSize(viewportWidth: number) {
	const wordmarkWidth = computeLaunchBrandWordmarkWidth(viewportWidth);
	const wordmarkHeight = Math.max(18, Math.round(wordmarkWidth / WORDMARK_TRUE_ASPECT));
	return clamp(Math.round(wordmarkHeight / LOGO_X_HEIGHT_RATIO), 68, 92);
}

export type LaunchBrandLockupMetrics = {
	launchWidth: number;
	wordmarkWidth: number;
	wordmarkHeight: number;
	wordmarkOffset: number;
	taglineGap: number;
	taglineWidth: number;
	taglineFontSize: number;
	taglineLetterSpacing: number;
	taglineLineHeight: number;
	totalHeight: number;
};

export function computeLaunchBrandLockupMetrics(viewportWidth: number, markSize: number): LaunchBrandLockupMetrics {
	const launchWidth = computeLaunchBrandWordmarkWidth(viewportWidth);
	const wordmarkWidth = launchWidth;
	const wordmarkHeight = Math.max(18, Math.round(wordmarkWidth / WORDMARK_TRUE_ASPECT));
	const wordmarkOffset = clamp(Math.round(markSize * 0.06), 6, 10);
	const taglineGap = clamp(Math.round(markSize * 0.11), 8, 18);
	const taglineWidth = launchWidth;
	const taglineFontSize = clamp(Math.round(launchWidth * 0.06), 18, 26);
	const taglineLetterSpacing = clamp(taglineFontSize * 0.07, 0.8, 1.6);
	const taglineLineHeight = Math.round(taglineFontSize * 1.45);
	const totalHeight = markSize + wordmarkOffset + wordmarkHeight + taglineGap + taglineLineHeight;

	return {
		launchWidth,
		wordmarkWidth,
		wordmarkHeight,
		wordmarkOffset,
		taglineGap,
		taglineWidth,
		taglineFontSize,
		taglineLetterSpacing,
		taglineLineHeight,
		totalHeight,
	};
}
