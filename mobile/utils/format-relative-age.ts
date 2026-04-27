/**
 * Compact relative-age formatter for marketplace cards.
 *
 * We deliberately keep it offline / i18n-light: the labels are tiny
 * ASCII fragments ("2h", "3d", "ahora") that compose the same way in
 * es/en/pt. Full locale-aware relative time strings would be better
 * long-term but a tightly constrained card cannot afford full phrases
 * like "hace aproximadamente 3 horas".
 *
 * Returns an empty string when the input is missing or invalid so the
 * caller can conditionally hide the element.
 */
export function formatRelativeAge(iso?: string | null): string {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (!Number.isFinite(then)) return '';
  const diffMs = Date.now() - then;
  if (diffMs < 0) return 'ahora';

  const sec = Math.floor(diffMs / 1000);
  if (sec < 60) return 'ahora';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  const week = Math.floor(day / 7);
  if (week < 4) return `${week}sem`;
  const month = Math.floor(day / 30);
  if (month < 12) return `${month}mes`;
  const year = Math.floor(day / 365);
  return `${year}a`;
}
