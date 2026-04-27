'use client';

import { useColdStart } from '@/contexts/ColdStartContext';
import { useI18n } from '@/contexts/I18nProvider';

const KNOWN_LABELS = new Set(['auth', 'login', 'register', 'email', 'feed']);

/**
 * Non-blocking top-anchored pill informing the user that the backend is
 * waking up. Appears after 2500ms of a tracked request being in flight.
 * Web counterpart of mobile's ColdStartOverlay.
 */
export function ColdStartOverlay() {
  const { visible, activeLabel } = useColdStart();
  const { t } = useI18n();

  if (!visible) return null;

  const key =
    activeLabel && KNOWN_LABELS.has(activeLabel) ? `coldStart.${activeLabel}` : 'coldStart.default';
  const label = t(key);
  const hint = t('coldStart.hint');

  return (
    <div
      role="status"
      aria-live="polite"
      className="pointer-events-none fixed left-1/2 top-4 z-[9999] -translate-x-1/2 transform"
    >
      <div className="flex items-center gap-3 rounded-full border border-white/10 bg-[#0a2233]/90 px-5 py-2.5 text-sm text-white shadow-xl backdrop-blur-md">
        <span
          className="inline-block h-2 w-2 animate-pulse rounded-full bg-[#f4c542]"
          aria-hidden="true"
        />
        <span className="font-medium">{label}</span>
        <span className="text-xs text-white/60">{hint}</span>
      </div>
    </div>
  );
}
