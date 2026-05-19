export type FeatureDensity = 'xs' | 'sm' | 'md';
export type FeatureCardSize = 'md' | 'sm' | 'xs' | 'compact';

export const CARD_STANDARD = {
  mediaRatio: 0.5,
  titleLines: 2,
  infoLines: 5,
} as const;

export interface FeatureListMetrics {
  density: FeatureDensity;
  isXs: boolean;
  isSm: boolean;
  scale: number;
  mediaWidth: number;
  rightBlockNarrow: number;
  rightBlockWide: number;
  titleSize: number;
  titleLineHeight: number;
  titleBlockMinHeight: number;
  tagSize: number;
  metaSize: number;
  rowGap: number;
  horizontalMargin: number;
  containerPadRight: number;
  infoPadLeft: number;
  infoPadRight: number;
}

export interface FeatureCardMetrics {
  size: FeatureCardSize;
  isXs: boolean;
  isSm: boolean;
  isCompact: boolean;
  viewportScale: number;
  baseCardWidth: number;
  baseImageHeight: number;
  cardWidth: number;
  imageHeight: number;
  layoutScale: number;
  paddingHorizontal: number;
  paddingTop: number;
  paddingBottom: number;
  titleFontSize: number;
  titleLineHeight: number;
  titleBlockHeight: number;
  metaFontSize: number;
  cardRadius: number;
  cardBorder: number;
  frameInset: number;
  frameRadius: number;
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

export function formatPublisherYearLine(publisher?: string | null, year?: string | number | null): string {
  const normalizedPublisher = typeof publisher === 'string' ? publisher.trim() : '';
  const normalizedYear = year === null || year === undefined ? '' : String(year).trim();
  if (normalizedPublisher && normalizedYear) return `${normalizedPublisher} · ${normalizedYear}`;
  if (normalizedPublisher) return normalizedPublisher;
  if (normalizedYear) return normalizedYear;
  return '\u2014';
}

export function getFeatureDensity(screenWidth: number): FeatureDensity {
  if (screenWidth < 360) return 'xs';
  if (screenWidth < 420) return 'sm';
  return 'md';
}

export function getStandardCardColumns(screenWidth: number): number {
  void screenWidth;
  return 2;
}

export function getFeatureScale(screenWidth: number) {
  return clamp(screenWidth / 390, 0.88, 1.62);
}

export function getFeatureListMetrics(screenWidth: number, density?: FeatureDensity): FeatureListMetrics {
  const resolvedDensity = density ?? getFeatureDensity(screenWidth);
  const isXs = resolvedDensity === 'xs';
  const isSm = resolvedDensity === 'sm';
  const scale = getFeatureScale(screenWidth);

  const mediaWidth = Math.round((isXs ? 74 : isSm ? 82 : 90) * scale);
  const titleSize = Math.round((isXs ? 13 : 14) * scale);
  const titleLineHeight = Math.round(titleSize * 1.22);

  return {
    density: resolvedDensity,
    isXs,
    isSm,
    scale,
    mediaWidth,
    rightBlockNarrow: Math.round((isXs ? 28 : isSm ? 34 : 38) * scale),
    rightBlockWide: Math.round((isXs ? 72 : isSm ? 82 : 90) * scale),
    titleSize,
    titleLineHeight,
    titleBlockMinHeight: titleLineHeight * 2,
    tagSize: Math.round((isXs ? 11 : 12) * scale),
    metaSize: Math.round((isXs ? 10 : 11) * scale),
    rowGap: Math.round(10 * scale),
    horizontalMargin: Math.round((isXs ? 10 : isSm ? 12 : 16) * scale),
    containerPadRight: Math.round((isXs ? 10 : isSm ? 12 : 14) * scale),
    infoPadLeft: Math.round((isXs ? 10 : 12) * scale),
    infoPadRight: Math.round((isXs ? 8 : 10) * scale),
  };
}

export function getFeatureCardMetrics(
  screenWidth: number,
  size: FeatureCardSize,
  cardWidthOverride?: number,
  imageHeightOverride?: number,
): FeatureCardMetrics {
  const isSm = size === 'sm';
  const isXs = size === 'xs';
  const isCompact = size === 'compact';

  const viewportScale = clamp(screenWidth / 390, 0.88, 1.18);
  const widthBase = isCompact ? 204 : isXs ? 136 : isSm ? 160 : 340;
  const imageBase = isCompact ? 144 : isXs ? 96 : isSm ? 180 : 240;
  const baseCardWidth = Math.round(widthBase * viewportScale);
  const baseImageHeight = Math.round(imageBase * viewportScale);

  const cardWidth = cardWidthOverride ?? baseCardWidth;
  const imageHeight = imageHeightOverride ?? baseImageHeight;
  const layoutReferenceWidth = cardWidthOverride ? widthBase : baseCardWidth;
  const layoutScale = clamp(cardWidth / Math.max(1, layoutReferenceWidth), 0.92, 1.82);

  const titleFontSize = Math.round((isCompact ? 18 : isXs ? 12 : isSm ? 18 : 30) * layoutScale);
  const titleLineHeight = Math.round((isCompact ? 22 : isXs ? 14 : isSm ? 22 : 34) * layoutScale);

  return {
    size,
    isXs,
    isSm,
    isCompact,
    viewportScale,
    baseCardWidth,
    baseImageHeight,
    cardWidth,
    imageHeight,
    layoutScale,
    paddingHorizontal: Math.round((isCompact ? 15 : isXs ? 10 : isSm ? 12 : 24) * layoutScale),
    paddingTop: Math.round((isCompact ? 15 : isXs ? 10 : isSm ? 12 : 24) * layoutScale),
    paddingBottom: Math.round((isCompact ? 16 : isXs ? 11 : isSm ? 12 : 28) * layoutScale),
    titleFontSize,
    titleLineHeight,
    titleBlockHeight: titleLineHeight * 2,
    metaFontSize: Math.round((isCompact ? 11 : isXs ? 8 : isSm ? 12 : 16) * layoutScale),
    cardRadius: Math.round(18 * layoutScale),
    cardBorder: Math.max(1, Math.round(2 * layoutScale)),
    frameInset: Math.max(4, Math.round(6 * layoutScale)),
    frameRadius: Math.max(10, Math.round(14 * layoutScale)),
  };
}

export function getCardInfoSlotGap(imageHeight: number, slotCount: number = CARD_STANDARD.infoLines): number {
  const safeSlots = Math.max(1, slotCount);
  const gap = Math.round(imageHeight / (safeSlots * 5.2));
  return clamp(gap, 3, 12);
}
