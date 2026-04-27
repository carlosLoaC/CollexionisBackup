/* eslint-disable @next/next/no-img-element */
import type { CSSProperties } from 'react';

type CollexionisMarkProps = {
  size?: number;
  className?: string;
  /** Controls the drop-shadow intensity. Defaults to `on`. */
  shadow?: 'on' | 'off';
};

/**
 * Web mirror of the mobile `CollexionisMark`.
 *
 * Renders the official brand PNG (same asset as mobile) instead of the
 * legacy SVG reconstruction so that web and mobile show the IDENTICAL
 * logo — same metallic texture, bullets, ring volumes and proportions.
 *
 * A subtle drop shadow gives the mark physical weight without touching
 * the glyph itself (equivalent to the mobile `BRAND_MARK_SHADOW`).
 */
export function CollexionisMark({ size = 64, className, shadow = 'on' }: CollexionisMarkProps) {
  const style: CSSProperties = {
    width: size,
    height: size,
    filter:
      shadow === 'on'
        ? 'drop-shadow(0 4px 10px rgba(0,0,0,0.25)) drop-shadow(0 1px 2px rgba(0,0,0,0.2))'
        : undefined,
  };
  return (
    <img
      src="/brand/logo-cx.png"
      alt="Collexionis"
      width={size}
      height={size}
      decoding="async"
      loading="eager"
      className={className}
      style={style}
    />
  );
}
