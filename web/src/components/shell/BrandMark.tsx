'use client';

import { CollexionisMark } from '@/components/ui/CollexionisMark';
import Image from 'next/image';
import Link from 'next/link';

type BrandSize = 'xs' | 'sm' | 'md' | 'lg';

const SIZE_MAP: Record<
  BrandSize,
  {
    mark: number;
    gap: string;
    shadow: string;
  }
> = {
  xs: {
    mark: 34,
    gap: 'gap-1.5',
    shadow: '[filter:drop-shadow(0_1px_4px_rgba(0,0,0,0.45))]',
  },
  sm: {
    mark: 48,
    gap: 'gap-2',
    shadow: '[filter:drop-shadow(0_1px_6px_rgba(0,0,0,0.55))]',
  },
  md: {
    mark: 62,
    gap: 'gap-2',
    shadow: '[filter:drop-shadow(0_1px_8px_rgba(0,0,0,0.6))]',
  },
  lg: {
    mark: 84,
    gap: 'gap-2.5',
    shadow: '[filter:drop-shadow(0_2px_10px_rgba(0,0,0,0.62))]',
  },
};

const WORDMARK_ASSET_RATIO = 650 / 54;
const MARK_X_HEIGHT_RATIO = 0.46;

function getWordmarkSize(mark: number) {
  const wordmarkHeight = Math.max(14, Math.round(mark * MARK_X_HEIGHT_RATIO));
  const wordmarkWidth = Math.round(wordmarkHeight * WORDMARK_ASSET_RATIO);
  return { wordmarkHeight, wordmarkWidth };
}

interface BrandMarkProps {
  href?: string;
  size?: BrandSize;
  clickable?: boolean;
  className?: string;
}

export function BrandMark({ href = '/', size = 'sm', clickable = true, className }: BrandMarkProps) {
  const sizing = SIZE_MAP[size];
  const { wordmarkHeight, wordmarkWidth } = getWordmarkSize(sizing.mark);
  const rootClassName = ['flex items-center leading-none', sizing.gap, className ?? ''].join(' ');
  const content = (
    <>
      <CollexionisMark size={sizing.mark} />
      <span
        className="relative overflow-hidden"
        style={{ width: `${wordmarkWidth}px`, height: `${wordmarkHeight}px` }}
      >
        <Image
          src="/brand/wordmark-tight.png"
          alt="Collexionis"
          width={650}
          height={54}
          className={['h-full w-full object-contain object-center', sizing.shadow].join(' ')}
          priority={size === 'lg' || size === 'md'}
        />
      </span>
    </>
  );

  if (!clickable) {
    return <span className={rootClassName}>{content}</span>;
  }

  return <Link href={href} className={rootClassName}>{content}</Link>;
}
