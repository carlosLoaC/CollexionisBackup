import { Fonts, withAlpha } from '@/constants/globals';
import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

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
  lineHeight,
  top = 0,
  left = 0,
  width,
  height,
  textOffsetY = -2,
  minimumFontScale = 0.78,
}: ListBrushMarkerProps) {
  if (!label) return null;

  return (
    <View style={[styles.anchor, { top, left }]}>
      <View style={[styles.brush, { width, minHeight: height }]}>
        <Svg style={[styles.svg, styles.svgMirrored]} viewBox="0 0 300 80" preserveAspectRatio="none">
          <Path
            d="M10 30 C 16 22, 26 18, 38 20 L 248 20 C 266 20, 279 23, 292 28 L 292 42 C 279 47, 266 50, 248 50 L 40 50 C 27 53, 18 50, 10 43 C 6 39, 6 34, 10 30 Z"
            fill={brushColor}
          />
          <Path
            d="M20 22 C 48 15, 76 24, 106 19 C 136 14, 168 24, 200 19 C 226 16, 252 21, 282 26"
            stroke={strokeColor}
            strokeWidth={2.4}
            strokeLinecap="round"
            fill="none"
          />
          <Path
            d="M18 55 C 48 63, 78 52, 108 58 C 138 64, 170 53, 202 58 C 228 61, 254 56, 282 50"
            stroke={strokeColor}
            strokeWidth={2.4}
            strokeLinecap="round"
            fill="none"
          />
        </Svg>

        <View style={[styles.textCenter, { transform: [{ translateY: textOffsetY }] }]}>
          <Text
            style={[
              styles.text,
              {
                color: textColor,
                fontSize,
                lineHeight,
              },
            ]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={minimumFontScale}
            ellipsizeMode="clip"
          >
            {label.slice(0, 10)}
          </Text>
        </View>
      </View>
    </View>
  );
}

export function buildListMarkerMetrics(mediaWidth: number, fontSize: number) {
  const slotWidth = Math.round(fontSize * 0.58 * 10 + 12);
  const brushWidth = Math.max(slotWidth, Math.round(mediaWidth * 0.84));
  const lineHeight = Math.max(fontSize + 2, Math.round(fontSize * 1.1));
  const height = Math.max(30, Math.round(lineHeight + 10));

  return {
    slotWidth,
    brushWidth,
    lineHeight,
    height,
  };
}

export function getDefaultBrushColors(cardColor: string, accentColor: string) {
  return {
    textColor: cardColor,
    brushColor: withAlpha(accentColor, 0.92),
    strokeColor: withAlpha(accentColor, 0.68),
  };
}

const styles = StyleSheet.create({
  anchor: {
    position: 'absolute',
  },
  brush: {
    minWidth: 64,
    minHeight: 30,
    justifyContent: 'center',
    alignItems: 'center',
  },
  svg: {
    ...StyleSheet.absoluteFillObject,
  },
  svgMirrored: {
    transform: [{ scaleX: -1 }],
  },
  textCenter: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    left: 0,
    right: 0,
  },
  text: {
    fontSize: 10,
    fontWeight: '700',
    fontFamily: Fonts.serifSemiBold || Fonts.serif,
    letterSpacing: 0.15,
    marginVertical: 0,
    textAlign: 'center',
    textAlignVertical: 'center',
    includeFontPadding: false,
    width: '100%',
  },
});
