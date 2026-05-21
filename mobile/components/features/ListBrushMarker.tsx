import { Fonts, withAlpha } from '@/constants/globals';
import { LinearGradient } from '@/components/ui/AppLinearGradient';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';

/**
 * Heraldic corner ribbon — replaces the previous "brush stroke" marker
 * everywhere it was used (collections cards, item cards, list rows,
 * showcase, transactions, transfers, offers, vitrina, etc.).
 *
 * The public prop API is preserved so existing call sites keep working
 * without changes:
 *   - `label`              -> text painted on the ribbon (uppercased)
 *   - `textColor`          -> ribbon text color (use the dark obsidian)
 *   - `brushColor`         -> ribbon fill color (use the brand gold)
 *   - `strokeColor`        -> shadow / accent (used as a soft drop tone
 *                             for the folded notches)
 *   - `fontSize`           -> font size of the ribbon text
 *   - `lineHeight`         -> line height of the ribbon text (kept for
 *                             API compat)
 *   - `top`, `left`        -> ignored. The ribbon always sits in the
 *                             top-left corner of the parent square.
 *   - `width`              -> hint for the corner box size; the ribbon
 *                             scales relative to it.
 *   - `height`             -> kept for API compat, unused beyond min.
 *   - `textOffsetY`,
 *     `minimumFontScale`   -> ignored (kept for API compat).
 */
interface ListBrushMarkerProps {
  label: string;
  textColor: string;
  brushColor: string;
  strokeColor: string;
  fontSize: number;
  lineHeight: number;
  top?: number;
  left?: number;
  width: number;
  height: number;
  textOffsetY?: number;
  minimumFontScale?: number;
}

export function ListBrushMarker({
  label,
  textColor,
  brushColor,
  strokeColor,
  fontSize,
  width,
}: ListBrushMarkerProps) {
  if (!label) return null;

  // Corner box: clipped square that hosts the rotated band. The size is
  // driven entirely by the host (callers pass a width hint computed from
  // their media area). We just clamp to a clinical visual range.
  const cornerSize = Math.max(40, Math.min(Math.round(width), 128));

  // Everything else scales off cornerSize so the ribbon stays in tune
  // with the host: tiny in list rows, balanced in cards.
  const trackedFontSize = Math.max(
    8,
    Math.min(Math.round(cornerSize * 0.18), Math.round(fontSize), 13),
  );
  const letterSpacing = Math.max(0.4, Math.round(trackedFontSize * 0.12 * 10) / 10);
  const bandHeight = Math.max(14, Math.round(trackedFontSize * 1.85));

  // Band rotates -45deg and crosses the corner box diagonally. To make
  // the text read perfectly centered on the visible diagonal, the band's
  // own geometric center MUST sit on the corner box's anti-diagonal
  // (x === y). We pick a single offset from the corner and derive both
  // axes from it — this is the trick that keeps the label centered
  // regardless of ribbon size.
  const bandWidth = Math.round(cornerSize * 1.55);
  const centerOffset = cornerSize * 0.42; // distance from corner to text center along x and y
  const bandLeft = Math.round(centerOffset - bandWidth / 2);
  const bandTop = Math.round(centerOffset - bandHeight / 2);

  // Folded-ribbon ear notch. Subtle but readable.
  const notchSize = Math.max(3, Math.round(bandHeight * 0.36));
  const notchColor = withAlpha(strokeColor, 0.85);

  const text = String(label).slice(0, 14).toUpperCase();

  return (
    <View pointerEvents="none" style={[styles.cornerHost, { width: cornerSize, height: cornerSize }]}>
      <View
        style={[
          styles.band,
          {
            top: bandTop,
            left: bandLeft,
            width: bandWidth,
            height: bandHeight,
          },
        ]}
      >
        <LinearGradient
          colors={[withAlpha(brushColor, 0.94), brushColor, withAlpha(brushColor, 0.82)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />
        {/* Hairline sheen on top edge — reads as polished metal. */}
        <View style={[styles.bandSheen, { backgroundColor: withAlpha('#ffffff', 0.18) }]} />

        <Text
          style={[
            styles.bandText,
            {
              color: textColor,
              fontSize: trackedFontSize,
              lineHeight: Math.round(trackedFontSize * 1.1),
              letterSpacing,
              fontFamily: Fonts.serifSemiBold || Fonts.serif,
            },
          ]}
          numberOfLines={1}
          ellipsizeMode="clip"
        >
          {text}
        </Text>

        {/* Folded-ribbon notches (left + right "ears" under the band). */}
        <View
          style={[
            styles.notch,
            styles.notchLeft,
            {
              borderTopWidth: notchSize,
              borderRightWidth: notchSize,
              borderTopColor: notchColor,
            },
          ]}
        />
        <View
          style={[
            styles.notch,
            styles.notchRight,
            {
              borderTopWidth: notchSize,
              borderLeftWidth: notchSize,
              borderTopColor: notchColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

/**
 * Layout metrics consumed by call sites. Preserved for backward
 * compatibility: every existing caller reads `brushWidth` / `slotWidth`
 * / `lineHeight` / `height` from this. We translate them into ribbon
 * sizing so the visual still respects the available media area.
 */
export function buildListMarkerMetrics(mediaWidth: number, fontSize: number) {
  // The ribbon should occupy roughly the top-left ~58% of the media
  // square — visible enough to read, small enough to leave the artwork
  // breathing. Clamped so we don't shrink to noise on tiny rows nor
  // dominate large cards.
  const brushWidth = Math.max(44, Math.min(Math.round(mediaWidth * 0.58), 96));
  const slotWidth = brushWidth;
  const lineHeight = Math.max(fontSize + 2, Math.round(fontSize * 1.1));
  const height = brushWidth;

  return {
    slotWidth,
    brushWidth,
    lineHeight,
    height,
  };
}

/**
 * Default tonal pairing for the ribbon: gold band with dark text.
 * `cardColor` is the surface color of the host card (used as text color
 * to read crisp on the gold band). `accentColor` is the brand gold.
 */
export function getDefaultBrushColors(cardColor: string, accentColor: string) {
  return {
    textColor: cardColor,
    brushColor: accentColor,
    strokeColor: withAlpha(accentColor, 0.55),
  };
}

const styles = StyleSheet.create({
  cornerHost: {
    position: 'absolute',
    top: 0,
    left: 0,
    overflow: 'hidden',
  },
  band: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
    transform: [{ rotate: '-45deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 5,
  },
  bandSheen: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1,
  },
  bandText: {
    fontWeight: '700',
    textAlign: 'center',
    includeFontPadding: false,
  },
  notch: {
    position: 'absolute',
    bottom: -1,
    width: 0,
    height: 0,
    borderStyle: 'solid',
    borderRightColor: 'transparent',
    borderLeftColor: 'transparent',
    borderBottomColor: 'transparent',
  },
  notchLeft: {
    left: 0,
  },
  notchRight: {
    right: 0,
  },
});
