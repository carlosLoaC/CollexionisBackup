import { BrandMark } from '@/components/shell/BrandMark';
import { cn } from '@/utils/utils';

type Size = 'sm' | 'md';

const SIZE_MAP: Record<Size, { badge: string; brandSize: 'sm' | 'md' }> = {
  sm: { badge: 'h-12 px-3', brandSize: 'sm' },
  md: { badge: 'h-16 px-4', brandSize: 'md' },
};

export function BrandedLoader({ size = 'md' }: { size?: Size }) {
  const sizing = SIZE_MAP[size];

  return (
    <div className="flex flex-col items-center gap-3">
      <div
        className={cn(
          'flex items-center justify-center rounded-full',
          'bg-card/60',
          sizing.badge,
        )}
      >
        <BrandMark size={sizing.brandSize} clickable={false} />
      </div>
    </div>
  );
}
