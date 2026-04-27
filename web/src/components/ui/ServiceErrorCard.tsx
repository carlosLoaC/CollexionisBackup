'use client';

import { useI18n } from '@/contexts/I18nProvider';
import { BrandMark } from '@/components/shell/BrandMark';
import { cn } from '@/utils/utils';

function classifyError(raw: string): 'connection' | 'server' | 'unknown' {
  const lower = raw.toLowerCase();
  if (/timeout|timed?\s*out|aborted/i.test(lower)) return 'connection';
  if (/network|fetch|dns|econnrefused|enotfound/i.test(lower)) return 'connection';
  if (/502|503|504|bad gateway|service unavailable|gateway/i.test(lower)) return 'server';
  if (/500|internal server/i.test(lower)) return 'server';
  return 'unknown';
}

type Props = {
  error: string;
  onRetry?: () => void;
  className?: string;
};

export function ServiceErrorCard({ error, onRetry, className }: Props) {
  const { t } = useI18n();

  const category = classifyError(error);
  const description =
    category === 'connection'
      ? t('common.errorConnection')
      : category === 'server'
        ? t('common.errorServer')
        : t('common.errorUnknown');

  return (
    <div
      className={cn(
        'flex flex-col items-center gap-3 rounded-xl border border-destructive/20 p-8 text-center',
        className,
      )}
    >
      <div className="opacity-45">
        <BrandMark size="sm" clickable={false} />
      </div>

      <h3 className="text-base font-semibold text-destructive">
        {t('common.errorTitle')}
      </h3>

      <p className="max-w-xs text-sm text-muted-foreground">
        {description}
      </p>

      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="mt-2 rounded-lg bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground transition-opacity hover:opacity-80 active:opacity-70"
        >
          {t('common.retry')}
        </button>
      ) : null}
    </div>
  );
}
