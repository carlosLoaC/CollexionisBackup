/**
 * Inspector i18n helpers.
 *
 * Turns a canonical enum value (e.g. `'Mint'`, `'Purchase'`, `'ForSale'`)
 * into a localized label using the `inspectorEnums.*` translation block.
 * Falls back to the canonical value when no translation exists, so
 * untranslated values still render readably.
 */
export type InspectorEnumKind = 'acquisition' | 'condition' | 'status' | 'marketAction' | 'rarity';

export function tEnum(
  t: (key: string) => string,
  kind: InspectorEnumKind,
  value: string | null | undefined,
): string {
  const raw = (value ?? '').trim();
  if (!raw) return '—';
  return t(`inspectorEnums.${kind}.${raw}`);
}

/** Localized inspector field label. */
export function tField(t: (key: string) => string, fieldKey: string): string {
  return t(`inspectorFields.${fieldKey}`);
}
