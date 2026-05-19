// Global mobile loading motion rules.
// 1. Loading feedback is local to each content surface.
// 2. Initial content reveals with a short fade, never a hard cut.
// 3. Inspector hydration uses a lighter local overlay with faster entry.
export const MOBILE_LOADING_MOTION = {
  contentRevealMs: 220,
  localOverlayEnterMs: 140,
  localOverlayExitMs: 220,
} as const;
