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
  const cornerSize = Math.max(36, Math.min(Math.round(width), 112));

  // Everything else scales off cornerSize. Minimal mode: tighter band,
  // shorter font, soft shadow — reads as a quiet accent, not a stamp.
  const trackedFontSize = Math.max(
    7,
    Math.min(Math.round(cornerSize * 0.15), Math.round(fontSize), 11),
  );
  const letterSpacing = Math.max(0.3, Math.round(trackedFontSize * 0.1 * 10) / 10);
  const bandHeight = Math.max(11, Math.round(trackedFontSize * 1.55));

  // Band rotates -45deg and crosses the corner box diagonally. To make
  // the text read perfectly centered on the visible diagonal, the band's
  // own geometric center MUST sit on the corner box's anti-diagonal
  // (x === y). We derive both axes from a single centerOffset.
  const bandWidth = Math.round(cornerSize * 1.55);
  const centerOffset = cornerSize * 0.38; // pulls the ribbon a bit closer to the corner
  const bandLeft = Math.round(centerOffset - bandWidth / 2);
  const bandTop = Math.round(centerOffset - bandHeight / 2);

  const text = String(label).slice(0, 14).toUpperCase();
  const edgeColor = withAlpha(strokeColor, 0.55);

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
            borderTopColor: edgeColor,
            borderBottomColor: edgeColor,
          },
        ]}
      >
        <LinearGradient
          colors={[withAlpha(brushColor, 0.92), brushColor, withAlpha(brushColor, 0.86)]}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={StyleSheet.absoluteFillObject}
        />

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
      </View>
    </View>
  );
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

/**
 * Layout metrics consumed by call sites. Preserved for backward
 * compatibility: every existing caller reads `brushWidth` / `slotWidth`
 * / `lineHeight` / `height` from this. We translate them into ribbon
 * sizing so the visual still respects the available media area.
 */
export function buildListMarkerMetrics(mediaWidth: number, fontSize: number) {
  // The ribbon should occupy roughly the top-left ~50% of the media
  // square — present but minimal, leaving the artwork breathing.
  const brushWidth = Math.max(40, Math.min(Math.round(mediaWidth * 0.5), 88));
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
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    shadowColor: '#000',
    shadowOpacity: 0.16,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  bandText: {
    fontWeight: '600',
    textAlign: 'center',
    includeFontPadding: false,
  },
});
