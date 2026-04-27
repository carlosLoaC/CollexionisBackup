import { Button } from '@/components/ui/button';
import { cn } from '@/utils/utils';
import { CheckSquare, LayoutGrid, List } from 'lucide-react';
import type { ReactNode } from 'react';

interface ViewModeButtonProps {
  active?: boolean;
  onClick?: () => void;
  title?: string;
  className?: string;
  disabled?: boolean;
  selectedStyle?: 'filled' | 'circle';
}

const baseClasses = 'h-9 w-9 border transition-all duration-200';
const filledInactiveClasses =
  'rounded-xl border-border/50 bg-card/50 text-foreground/70 shadow-sm hover:bg-card/70 hover:border-border/70';
const filledActiveClasses =
  'rounded-xl border-accent/50 bg-accent/15 text-accent shadow-[0_6px_16px_rgba(0,0,0,0.25)]';
const circleInactiveClasses =
  'rounded-full border-transparent bg-transparent text-muted-foreground hover:text-foreground/80';
const circleActiveClasses =
  'rounded-full border-ui-badge-accentText bg-transparent text-ui-badge-accentText';

function ViewModeButton({
  active,
  onClick,
  title,
  className,
  disabled,
  selectedStyle = 'filled',
  children,
}: ViewModeButtonProps & { children: ReactNode }) {
  const isCircle = selectedStyle === 'circle';

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      onClick={onClick}
      title={title}
      disabled={disabled}
      className={cn(
        baseClasses,
        isCircle
          ? active
            ? circleActiveClasses
            : circleInactiveClasses
          : active
            ? filledActiveClasses
            : filledInactiveClasses,
        className
      )}
    >
      {children}
    </Button>
  );
}

export function ViewChecklistButton(props: ViewModeButtonProps) {
  return (
    <ViewModeButton {...props}>
      <CheckSquare
        className={cn(
          'h-4 w-4',
          props.active
            ? props.selectedStyle === 'circle'
              ? 'text-ui-badge-accentText'
              : 'text-accent'
            : 'text-muted-foreground'
        )}
      />
    </ViewModeButton>
  );
}

export function ViewCardButton(props: ViewModeButtonProps) {
  return (
    <ViewModeButton {...props}>
      <LayoutGrid
        className={cn(
          'h-4 w-4',
          props.active
            ? props.selectedStyle === 'circle'
              ? 'text-ui-badge-accentText'
              : 'text-accent'
            : 'text-muted-foreground'
        )}
      />
    </ViewModeButton>
  );
}

export function ViewListButton(props: ViewModeButtonProps) {
  return (
    <ViewModeButton {...props}>
      <List
        className={cn(
          'h-4 w-4',
          props.active
            ? props.selectedStyle === 'circle'
              ? 'text-ui-badge-accentText'
              : 'text-accent'
            : 'text-muted-foreground'
        )}
      />
    </ViewModeButton>
  );
}
