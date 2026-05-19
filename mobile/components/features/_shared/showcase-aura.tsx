// =============================================================================
//  ShowcaseAura — radial premium aura for the public showcase card.
// =============================================================================
//
//  Why this module exists
//  ----------------------
//  The previous implementation built the aura by stacking two `View`s with
//  `shadow*` props and `elevation`. That approach has three structural problems:
//
//    1) shadow/elevation renders a *rectangle* — the lower edge gets clipped
//       against the tab bar / parent backgrounds, producing the visible
//       "cuadrado sin color" artifact reported by the team.
//    2) shadow color cannot be animated in sync with the inner content, so the
//       aura and the card never breathed together.
//    3) shadow rendering on Android (elevation) is famously inconsistent and
//       does not respect non-rectangular silhouettes.
//
//  We replace it with a **radial-gradient SVG** painted just outside the card
//  silhouette. The SVG is organic, non-rectangular, GPU-accelerated, and lives
//  inside a normal `Animated.View` so it can be driven by the same master
//  Animated.Value as the inner pulse and the button glow — true synchrony.
//
//  Status accents
//  --------------
//  We also export a single `getStatusAccent(status, palette)` helper. Every
//  visual that needs to communicate intent (border tint, aura color, button
//  fill, inner wash, ornament breathing) reads from this one map, so changing
//  the language of "ForSale vs ForTrade vs ForAuction vs Trading" is a single
//  edit, not a hunt across files.
// =============================================================================

import { Animated, StyleSheet, View, type ColorValue } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { withAlpha } from '../../../constants/globals';
import type { useThemePalette } from '../../../hooks/use-theme-palette';

export type ShowcaseStatus = 'ForSale' | 'ForTrade' | 'ForAuction' | 'Trading';

type Palette = ReturnType<typeof useThemePalette>;

export type StatusAccent = {
  /** Main hue — used for button fill, border, aura center. */
  primary: ColorValue;
  /** Slightly darker variant — used for button gradient bottom, pulse deepening. */
  deep: ColorValue;
  /** Foreground (text/icon over `primary` fill). */
  onPrimary: ColorValue;
};

/**
 * Map a marketplace status to a coherent color triplet.
 *
 * Design decision (vitrine integrity): the aura, halo and card chromatics
 * are **always brand gold**. Status is communicated through the CTA icon,
 * label and a subtle status hint (used only as a *trim* — never as the
 * dominant card chroma). A multi-colour aura turns the gallery into a
 * traffic light; a single, consistent gold halo is what reads as
 * "international, museum-grade product".
 *
 * `primary` / `deep` are kept around so the CTA can still pick up a
 * status-specific accent for its inner stroke/icon, but the main card
 * surfaces (aura, halo, pulse) all consume the brand accent directly via
 * `palette.uiBadgeAccentText`.
 */
export function getStatusAccent(
  status: ShowcaseStatus | undefined,
  palette: Palette,
): StatusAccent {
  // Gold accent foundation — shared across every status.
  const gold: StatusAccent = {
    primary: palette.uiBadgeAccentText,
    deep: withAlpha(palette.uiBadgeAccentText, 0.62),
    onPrimary: palette.accentForeground,
  };

  switch (status) {
    case 'ForSale':
    case 'ForTrade':
    case 'ForAuction':
    case 'Trading':
    default:
      return gold;
  }
}

// -----------------------------------------------------------------------------
// ShowcaseAura — the SVG radial bloom.
// -----------------------------------------------------------------------------

type ShowcaseAuraProps = {
  /** Full width of the aura including the bloom margin. */
  width: number;
  /** Full height of the aura including the bloom margin. */
  height: number;
  /** Card corner radius (used to align the inner cutout). */
  cardRadius: number;
  /** How far the aura extends beyond the card silhouette, in px. */
  thickness: number;
  /** Status-driven center color of the aura. */
  color: ColorValue;
  /** Intensity multiplier driven from the parent (Animated.Value 0..1). */
  opacity: Animated.AnimatedInterpolation<number> | number;
  /** Whether the aura should render at all (parent gating). */
  enabled: boolean;
};

const AnimatedView = Animated.createAnimatedComponent(View);

/**
 * A non-rectangular, radial bloom painted *around* the card.
 *
 * Implementation note — why we use `userSpaceOnUse`:
 *   When SVG `RadialGradient` runs in the default `objectBoundingBox` mode,
 *   the `r=55%` radius is expressed in *bounding-box units*, which makes the
 *   bloom collapse into an oval whenever the host rect is non-square (and
 *   showcase cards are always tall portraits). The visible artefact is a
 *   bloom that fills the sides but leaves the top/bottom edges dim — exactly
 *   the "oval, no llega a las esquinas" feedback we got.
 *
 *   Switching to `userSpaceOnUse` and explicit pixel coords (`cx = w/2`,
 *   `cy = h/2`, `r = max(w,h)*0.6`) forces the gradient to be a *true circle*
 *   centred on the card, large enough to feather past every corner. The
 *   result is a uniform halo that hugs the silhouette regardless of aspect
 *   ratio.
 */
export function ShowcaseAura({
  width,
  height,
  thickness,
  color,
  opacity,
  enabled,
}: ShowcaseAuraProps) {
  if (!enabled) return null;
  // -------------------------------------------------------------------
  // Why we paint into an *over-sized* canvas
  // -------------------------------------------------------------------
  // The previous implementation drew the radial gradient inside an SVG
  // whose viewport was exactly `width × height`. Even with a generous
  // radius the gradient still had to *terminate* at the SVG borders, so
  // the rectangular SVG silhouette was visible whenever the gradient
  // didn't have enough room to feather to true transparency — producing
  // the "esquinas cuadradas" the team reported.
  //
  // The fix is geometric: paint the gradient inside a canvas that is
  // significantly larger than the visible card (1.6× on each axis) and
  // center the radial circle in *that* extended space. The gradient
  // now feathers to alpha 0 well inside the SVG borders, so the visible
  // halo only ever shows the soft, fully-transparent tail — no
  // rectangular edges, no straight lines, no clipping. The host
  // wrapper (`AnimatedView` below) is offset by `-overshoot` so the
  // extra canvas extends *outside* the card, exactly where we want the
  // glow to live.
  // -------------------------------------------------------------------
  const overshoot = Math.round(Math.max(width, height) * 0.32);
  const canvasWidth = width + overshoot * 2;
  const canvasHeight = height + overshoot * 2;
  const cx = canvasWidth / 2;
  const cy = canvasHeight / 2;
  // Radius reaches just past the card's far corner, with a small
  // margin so the soft tail still has room to decay inside the
  // canvas. Half-diagonal × 0.72 gives a generous halo without
  // blowing into the SVG border.
  const cardDiagonal = Math.sqrt(width * width + height * height);
  const r = Math.round(cardDiagonal * 0.72);
  return (
    <AnimatedView
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFillObject,
        {
          top: -(thickness + overshoot),
          left: -(thickness + overshoot),
          right: -(thickness + overshoot),
          bottom: -(thickness + overshoot),
          alignItems: 'center',
          justifyContent: 'center',
          opacity,
        },
      ]}
    >
      <Svg
        width={canvasWidth}
        height={canvasHeight}
        style={StyleSheet.absoluteFillObject}
      >
        <Defs>
          <RadialGradient
            id="showcase-aura"
            cx={cx}
            cy={cy}
            r={r}
            fx={cx}
            fy={cy}
            gradientUnits="userSpaceOnUse"
          >
            {/*
              Smooth multi-stop fall-off. The 0.0 → 0.45 → 0.7 → 0.85
              progression keeps the halo dense near the silhouette and
              then *accelerates* into transparency, so the visible bloom
              has a gallery-light feel and the tail is invisibly thin
              before reaching any canvas edge.
            */}
            <Stop offset="0%" stopColor={String(color)} stopOpacity={0.55} />
            <Stop offset="18%" stopColor={String(color)} stopOpacity={0.42} />
            <Stop offset="38%" stopColor={String(color)} stopOpacity={0.22} />
            <Stop offset="60%" stopColor={String(color)} stopOpacity={0.08} />
            <Stop offset="82%" stopColor={String(color)} stopOpacity={0.02} />
            <Stop offset="100%" stopColor={String(color)} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect
          x="0"
          y="0"
          width={canvasWidth}
          height={canvasHeight}
          fill="url(#showcase-aura)"
        />
      </Svg>
    </AnimatedView>
  );
}
