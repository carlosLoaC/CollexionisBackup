import React from 'react';
import Svg, { Ellipse, Path, Defs, LinearGradient, Stop, G } from 'react-native-svg';

interface CoinStackIconProps {
  size?: number;
  color?: string;
}

/**
 * Vertical stack of three coins, filled with metal gradient for visible
 * depth. Reads cleanly at 12px (chip) and scales smoothly up to 32px+.
 *
 * The `color` prop is the brand base tone (typically `palette.accentGold`).
 * We derive a lighter highlight, a darker side face, and an edge stroke
 * automatically from that base so the parent only needs to pass one color.
 */
export function CoinStackIcon({ size = 14, color = '#D4A24C' }: CoinStackIconProps) {
  const { face, side, highlight, edge } = deriveTones(color);

  const RX = 9;
  const RY = 2.6;
  const SIDE_H = 2.4;
  const cy = [6, 12, 18];

  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Defs>
        <LinearGradient id="coinFace" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={highlight} />
          <Stop offset="1" stopColor={face} />
        </LinearGradient>
        <LinearGradient id="coinSide" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={face} />
          <Stop offset="1" stopColor={side} />
        </LinearGradient>
      </Defs>

      {cy.map((y, i) => (
        <G key={i}>
          <Path
            d={`M ${12 - RX} ${y} V ${y + SIDE_H} A ${RX} ${RY} 0 0 0 ${12 + RX} ${y + SIDE_H} V ${y} Z`}
            fill="url(#coinSide)"
          />
          <Ellipse cx={12} cy={y} rx={RX} ry={RY} fill="url(#coinFace)" />
          <Ellipse
            cx={12}
            cy={y}
            rx={RX}
            ry={RY}
            stroke={edge}
            strokeWidth={0.6}
            fill="none"
          />
          <Ellipse cx={12} cy={y} rx={2.2} ry={0.7} fill={edge} opacity={0.45} />
        </G>
      ))}
    </Svg>
  );
}

function deriveTones(color: string) {
  const hex = parseHex(color);
  if (!hex) {
    return { face: '#D4A24C', side: '#8C6418', highlight: '#F2D58A', edge: '#5C3F0C' };
  }
  return {
    face: color,
    side: shade(hex, -0.35),
    highlight: shade(hex, 0.35),
    edge: shade(hex, -0.55),
  };
}

function parseHex(c: string): { r: number; g: number; b: number } | null {
  const m = c.match(/^#?([0-9a-fA-F]{6})$/);
  if (!m) return null;
  const n = parseInt(m[1], 16);
  return { r: (n >> 16) & 0xff, g: (n >> 8) & 0xff, b: n & 0xff };
}

function shade({ r, g, b }: { r: number; g: number; b: number }, amount: number): string {
  const adj = (v: number) =>
    Math.max(0, Math.min(255, Math.round(amount >= 0 ? v + (255 - v) * amount : v * (1 + amount))));
  const toHex = (v: number) => v.toString(16).padStart(2, '0');
  return `#${toHex(adj(r))}${toHex(adj(g))}${toHex(adj(b))}`;
}

export default CoinStackIcon;
