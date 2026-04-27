import { useI18n } from '@/contexts/I18nProvider';
import { brandFont } from '@/components/shell/brand-font';
import { Button } from '@/components/ui/button';
import { ViewCardButton, ViewChecklistButton, ViewListButton } from '@/components/ui/view-mode-buttons';
import { cn } from '@/utils/utils';
import { ChevronLeft } from 'lucide-react';
import { ReactNode } from 'react';

type ViewMode = 'card' | 'list' | 'checklist';

interface BreadcrumbItem {
  label: string;
  onClick?: () => void;
}

interface ExplorerHeaderProps {
  title: string;
  subtitle?: string;
  breadcrumb?: BreadcrumbItem[];
  viewMode?: ViewMode;
  onViewModeChange?: (mode: ViewMode) => void;
  onBack?: () => void;
  backLabel?: string;
  rightAside?: ReactNode;
  actions?: ReactNode;
  className?: string;
  showChecklist?: boolean;
  viewModeOrder?: ViewMode[];
  viewModeSelectedStyle?: 'filled' | 'circle';
}

export function ExplorerHeader({
  title,
  subtitle,
  breadcrumb,
  viewMode,
  onViewModeChange,
  onBack,
  backLabel,
  rightAside,
  actions,
  className,
  showChecklist = true,
  viewModeOrder,
  viewModeSelectedStyle = 'filled',
}: ExplorerHeaderProps) {
	const { t } = useI18n();
  const modes: ViewMode[] = viewModeOrder && viewModeOrder.length > 0
    ? viewModeOrder
    : showChecklist
      ? ['checklist', 'card', 'list']
      : ['card', 'list'];

  return (
    <div
      className={cn(
		'flex items-start justify-between gap-4 px-4 md:px-6 py-3 bg-transparent text-foreground',
        className
      )}
    >
      <div className="flex items-start gap-3 min-w-0">
        {onBack && (
          <Button
            variant="ghost"
            size="sm"
            onClick={onBack}
            className="h-8 w-8 p-0 -ml-1 text-muted-foreground hover:text-foreground"
            aria-label={backLabel || t('explorer.back')}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
        )}
        <div className="flex flex-col gap-1 min-w-0">
          <div className="flex items-center gap-2 min-w-0">
			<h2
				className={cn(
					brandFont.className,
                'text-xl font-semibold text-foreground sm:text-2xl truncate',
                '[text-shadow:0_1px_8px_hsl(var(--cx-accent)/0.18)]'
				)}
			>
				{title}
			</h2>
          </div>
          {subtitle ? (
            <p className="truncate text-xs text-muted-foreground sm:text-sm">{subtitle}</p>
          ) : null}
        </div>
      </div>

      <div className="flex items-center gap-2">
        {actions ? <div className="flex items-center gap-2">{actions}</div> : null}
        {onViewModeChange && viewMode && (
          <div className="flex items-center gap-2">
            {modes.map((mode) => {
              if (mode === 'checklist' && !showChecklist) return null;

              if (mode === 'checklist') {
                return (
                  <ViewChecklistButton
                    key="checklist"
                    active={viewMode === 'checklist'}
                    onClick={() => onViewModeChange('checklist')}
                    title={t('explorer.checklistView')}
                    selectedStyle={viewModeSelectedStyle}
                  />
                );
              }

              if (mode === 'card') {
                return (
                  <ViewCardButton
                    key="card"
                    active={viewMode === 'card'}
                    onClick={() => onViewModeChange('card')}
                    title={t('explorer.gridView')}
                    selectedStyle={viewModeSelectedStyle}
                  />
                );
              }

              return (
                <ViewListButton
                  key="list"
                  active={viewMode === 'list'}
                  onClick={() => onViewModeChange('list')}
                  title={t('explorer.listView')}
                  selectedStyle={viewModeSelectedStyle}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
