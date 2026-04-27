export const formatItemNumber = (value?: string | number): string | null => {
  if (value === undefined || value === null) return null;
  const raw = String(value).trim().replace(/^#/, '');
  if (!raw) return null;
  if (/^\d+$/.test(raw)) return raw.padStart(3, '0');
  return raw;
};
