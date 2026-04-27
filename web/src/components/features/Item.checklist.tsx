'use client';

import { cn } from '@/utils/utils';

export interface ItemChecklistProps {
  id: string;
  name?: string;
  number?: string;
  copiesCount?: number;
  disabled?: boolean;
  onAdd?: (id: string) => void;
  onRemoveLast?: (id: string) => void;
}

export function ItemChecklist({
  id,
  name,
  number = '000',
  copiesCount = 0,
  disabled = false,
  onAdd,
  onRemoveLast,
}: ItemChecklistProps) {
  const hasCopies = copiesCount > 0;
  const showCount = copiesCount > 1;

  return (
    <button
      type="button"
      disabled={disabled}
      onClick={() => onAdd?.(id)}
      onContextMenu={(event) => {
        event.preventDefault();
        if (disabled || !hasCopies) return;
        onRemoveLast?.(id);
      }}
      aria-label={name || `Ítem ${number}`}
      title={name || `Ítem ${number}`}
      className={cn("group relative flex items-center justify-center", !hasCopies && "grayscale opacity-75")}
    >
      <div
        className={cn(
          'relative flex h-10 w-10 items-center justify-center rounded-full border text-center transition-all sm:h-11 sm:w-11',
          hasCopies
            ? 'border-ui-progress-start bg-ui-progress-start/20 text-foreground shadow-[0_0_0_2px_hsl(var(--cx-ui-progress-start)/0.22)]'
            : 'border-ui-list-border bg-ui-list-bg/80 text-ui-check-offText group-hover:border-ui-check-hoverBorder group-hover:bg-ui-check-hoverBg',
          disabled && 'cursor-not-allowed opacity-50'
        )}
      >
        <span
          className={cn(
            'max-w-[30px] truncate px-0.5 text-sm tracking-normal tabular-nums sm:max-w-[34px] sm:text-sm',
            hasCopies ? 'font-extrabold text-foreground' : 'font-medium text-ui-check-offText'
          )}
        >
          {number}
        </span>

        {showCount && (
          <div className="absolute -right-1.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full border border-ui-progress-start bg-ui-list-bg px-1 shadow-sm sm:h-[18px] sm:min-w-[18px]">
            <span className="text-[9px] font-extrabold text-ui-progress-start sm:text-[10px]">{copiesCount}</span>
          </div>
        )}
      </div>
    </button>
  );
}
