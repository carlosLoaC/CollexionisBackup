'use client';

import { CollexionisMark } from '@/components/ui/CollexionisMark';
import Image from 'next/image';

const WORDMARK_ASSET_RATIO = 650 / 54;
const MARK_X_HEIGHT_RATIO = 0.46;

/**
 * Canonical Collexionis brand lockup (web) — mirrors mobile BrandLockup.
 * Stacked: logo on top, silver metallic COLLEXIONIS wordmark below.
 * This is the ONLY brand surface: tabs, pages, emails, social cards.
 */
export function BrandLockup({
  markSize = 120,
  className = '',
  tagline,
}: {
  markSize?: number;
  className?: string;
  tagline?: string;
}) {
  const wordmarkHeight = Math.max(14, Math.round(markSize * MARK_X_HEIGHT_RATIO));
  const wordmarkWidth = Math.round(wordmarkHeight * WORDMARK_ASSET_RATIO);
  const wordmarkOffset = Math.round(markSize * -0.04);

  return (
    <div
      className={[
        'flex flex-col items-center justify-center',
        '[filter:drop-shadow(0_0_14px_hsl(var(--cx-accent)/0.14))]',
        className,
      ].join(' ')}
    >
      <CollexionisMark size={markSize} />

      <span
        className="relative inline-flex items-center justify-center leading-none"
        style={{
          marginTop: `${wordmarkOffset}px`,
          width: `${wordmarkWidth}px`,
          height: `${wordmarkHeight}px`,
        }}
      >
        <Image
          src="/brand/wordmark-tight.png"
          alt="Collexionis"
          width={650}
          height={54}
          className="h-full w-full object-contain [filter:drop-shadow(0_2px_10px_rgba(0,0,0,0.62))]"
          priority
        />
      </span>

      {tagline ? (
        <span
          className="mt-1 text-[hsl(var(--cx-text-muted))] uppercase font-medium"
          style={{
            fontSize: `${Math.max(9, Math.round(markSize * 0.08))}px`,
            letterSpacing: `${Math.max(1.2, markSize * 0.018)}px`,
          }}
        >
          {tagline}
        </span>
      ) : null}
    </div>
  );
}

export default BrandLockup;
