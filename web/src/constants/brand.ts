export type BrandScale = 'sm' | 'header' | 'md' | 'hero';

type BrandLockupSpec = {
  iconPx: number;
  titleClass: string;
  trackingClass: string;
  gapClass: string;
};

// Single source of truth for icon:title proportions used across web branding.
export const BRAND_LOCKUP_SCALE: Record<BrandScale, BrandLockupSpec> = {
  sm: {
    iconPx: 36,
    titleClass: 'text-[0.94rem] sm:text-[1.02rem]',
    trackingClass: 'tracking-[0.12em] sm:tracking-[0.165em]',
    gapClass: 'gap-2.5',
  },
  header: {
    iconPx: 40,
    titleClass: 'text-[0.98rem] sm:text-[1.18rem]',
    trackingClass: 'tracking-[0.12em] sm:tracking-[0.172em]',
    gapClass: 'gap-3',
  },
  md: {
    iconPx: 56,
    titleClass: 'text-[1.25rem] sm:text-[2.02rem]',
    trackingClass: 'tracking-[0.13em] sm:tracking-[0.18em]',
    gapClass: 'gap-3.5',
  },
  hero: {
    iconPx: 82,
    titleClass: 'text-[1.55rem] sm:text-[2.72rem]',
    trackingClass: 'tracking-[0.12em] sm:tracking-[0.18em]',
    gapClass: 'gap-4',
  },
};

export const BRAND_ICON_SURFACES = {
  loader: {
    sm: 36,
    md: 48,
  },
  error: 48,
} as const;
