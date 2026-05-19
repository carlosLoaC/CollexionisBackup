/**
 * Shared geometry for the global tab transparency mask.
 *
 * Spec:
 *  - Top fade band = 14% of screen height. Internally split as:
 *      ~60% alpha-0 plateau (CLEAN safe zone behind the header), then a
 *      fast curve to alpha-1, then a small alpha-1 plateau buffer.
 *    The plateau guarantees the header reads on a uniform empty zone
 *    instead of through a half-transparent ramp.
 *  - Bottom fade band height is dynamic and equals the menu's live visual
 *    footprint plus a fixed transition curve (handled by TabScreen).
 *  - Pre-content inset is just the curve+buffer portion of the band, NOT
 *    the full band. The alpha-0 plateau is "behind the header" anyway —
 *    overlapping content into it costs nothing visually, and it removes
 *    the dead-space gap between header and the first content row.
 */
const TOP_BAND_RATIO = 0.14;
const TOP_PLATEAU_RATIO = 0.60; // 60% of band is alpha-0 (clean zone)
// Extra breathing room added to the global pre-content inset so the
// first row of content doesn't kiss the bottom edge of the header band.
// Calibrated visually so avatars/titles in feed cards (Home) and list
// rows clear the soft transparency plateau cleanly.
const EXTRA_BREATHING = 12;

export function getGlobalTabTopFadeBandHeight(screenHeight: number): number {
  return Math.round(Math.max(0, screenHeight) * TOP_BAND_RATIO);
}

export function getGlobalTabTopFadePlateauRatio(): number {
  return TOP_PLATEAU_RATIO;
}

export function getGlobalTabTopStripHeight(contentTopInset: number, screenHeight: number): number {
  // The mask top strip IS the 10% fade band. The safe-area inset is
  // handled separately by the per-tab content padding.
  return getGlobalTabTopFadeBandHeight(screenHeight);
}

export function getGlobalTabPreContentInset(contentTopInset: number, screenHeight: number): number {
  // Inject only the curve+buffer portion of the top band, NOT the full
  // band. The alpha-0 plateau (top 60% of band) sits BEHIND the header
  // anyway, so overlapping content into it is visually free and removes
  // dead space between header and first row. Falls back to safe-area on
  // notched devices so content is never clipped by hardware chrome.
  // Adds a small fixed breathing room so the first row never kisses the
  // header edge — calibrated against Library's card mode (the canonical
  // reference layout).
  const band = getGlobalTabTopFadeBandHeight(screenHeight);
  const visibleInset = Math.round(band * (1 - TOP_PLATEAU_RATIO));
  const safe = Math.max(0, contentTopInset);
  return Math.max(safe, visibleInset) + EXTRA_BREATHING;
}
