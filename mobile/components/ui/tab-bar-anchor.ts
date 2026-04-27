/**
 * Tab-bar anchor — single source of truth for the geometry of the
 * Home-slot monogram inside AppTabMenu.
 *
 * Both AppTabMenu (renders the icon) and the root layout (computes the
 * outro drop target) consume this so the post-login choreography lands
 * pixel-exact on the real tab icon. If one formula drifts, the drop
 * will visibly jump. Any tuning MUST stay here.
 */

const clamp = (value: number, min: number, max: number) =>
  Math.max(min, Math.min(max, value));

export const TAB_LABEL_WRAP_MIN_HEIGHT = 16;

export type TabBarAnchorInput = {
  width: number;
  screenHeight: number;
  insetBottom: number;
  /** Number of items in the first (visible) row. Defaults to 5. */
  itemCount?: number;
  /** Zero-based index of the Home item inside the first row. Defaults to 2 (collector). */
  homeItemIndex?: number;
};

export type TabBarAnchor = {
  /** Uniform size scale driven by screen width (matches AppTabMenu). */
  sizeScale: number;
  /** Paddings/gaps used inside each tab item. */
  itemVerticalPadding: number;
  itemGap: number;
  /** Home monogram visible size (px). */
  homeIconSize: number;
  /** Menu wrapper paddingBottom (must match AppTabMenu exactly). */
  paddingBottom: number;
  /** Height the row actually renders at (driven by Home item content). */
  rowHeight: number;
  /** Distance from the row BOTTOM to the Home icon CENTER. */
  homeIconCenterFromRowBottom: number;
  /**
   * Optical Y offset applied to the Home monogram. The PNG has its
   * ring slightly above the geometric center (bullets hang to the
   * right), so the icon reads "too high" vs the MaterialIcons siblings
   * whose glyph mass is centered. We translate the monogram down by
   * this amount inside the item, and the outro drop target is shifted
   * by the same delta so the choreography still lands pixel-exact.
   */
  homeIconOpticalOffsetY: number;
  /** Screen-space center of the Home icon (drop target for outro). */
  centerX: number;
  centerY: number;
};

export function computeTabBarAnchor({
  width,
  screenHeight,
  insetBottom,
  itemCount = 5,
  homeItemIndex = 2,
}: TabBarAnchorInput): TabBarAnchor {
  const sizeScale = clamp(width / 390, 0.9, 1.18);

  // Tight vertical rhythm: the menu is status-bar-like furniture and
  // must not steal screen estate. Previous clamps (8/76) produced rows
  // that felt bloated once the Home icon shrank.
  const itemVerticalPadding = Math.round(clamp(5 * sizeScale, 4, 7));
  const itemGap = Math.round(clamp(2 * sizeScale, 2, 4));
  // Sibling stack = menuIconSize (~20) + itemGap + label line (~14)
  //                ≈ 37 px. Home monogram is the brand anchor of the
  // bar (it's also the landing target of the outro choreography), so
  // it is deliberately 2×+ the sibling icon size. Visually this matches
  // the reference mock where the monogram clearly dominates the row.
  const homeIconSize = Math.round(clamp(60 * sizeScale, 54, 68));
  const rowHorizontalPadding = Math.round(clamp(8 * sizeScale, 6, 14));

  // Must mirror AppTabMenu wrapper's paddingBottom formula exactly.
  const paddingSmall = Math.round(clamp(6 * sizeScale, 4, 10));
  const paddingBottom = Math.max(paddingSmall, insetBottom);

  // Two intrinsic stacks compete for row height:
  //   - Home: just the monogram + vertical padding (no label).
  //   - Siblings: icon + gap + label wrap + vertical padding.
  // Row collapses to whichever is taller.
  const siblingIconSize = Math.round(clamp(20 * sizeScale, 18, 23));
  const siblingIntrinsicHeight =
    itemVerticalPadding +
    siblingIconSize +
    itemGap +
    TAB_LABEL_WRAP_MIN_HEIGHT +
    itemVerticalPadding;
  const homeIntrinsicHeight =
    itemVerticalPadding + homeIconSize + itemVerticalPadding;
  const rowMinHeight = Math.round(clamp(54 * sizeScale, 50, 64));
  const rowHeight = Math.max(
    rowMinHeight,
    siblingIntrinsicHeight,
    homeIntrinsicHeight,
  );

  // Home item no longer carries a hidden label, so its icon is simply
  // centered inside the item (alignItems: 'center' + justifyContent:
  // 'center'). That puts the icon center exactly at rowHeight / 2.
  const homeIconCenterFromRowBottom = rowHeight / 2;

  // Optical correction: ~6 % of icon size nudges the monogram down so
  // its visual center matches MaterialIcons siblings (whose glyph
  // mass sits slightly below geometric center thanks to the label
  // below them).
  const homeIconOpticalOffsetY = Math.round(clamp(homeIconSize * 0.06, 2, 5));

  // With flex:1 items and space-between, item i's center X is:
  //   rowHorizontalPadding + (i + 0.5) * itemWidth
  //   where itemWidth = (width - 2 * rowHorizontalPadding) / itemCount.
  const itemWidth = (width - 2 * rowHorizontalPadding) / itemCount;
  const centerX = rowHorizontalPadding + (homeItemIndex + 0.5) * itemWidth;
  // Shift the drop target down by the same optical offset applied to
  // the monogram inside AppTabMenu so the outro lands on the visible
  // glyph, not the invisible geometric center.
  const centerY =
    screenHeight - paddingBottom - homeIconCenterFromRowBottom + homeIconOpticalOffsetY;

  return {
    sizeScale,
    itemVerticalPadding,
    itemGap,
    homeIconSize,
    paddingBottom,
    rowHeight,
    homeIconCenterFromRowBottom,
    homeIconOpticalOffsetY,
    centerX,
    centerY,
  };
}
