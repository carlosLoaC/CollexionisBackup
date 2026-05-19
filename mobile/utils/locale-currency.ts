/**
 * locale-currency
 *
 * Derives a sensible default ISO 4217 currency code from the device locale,
 * without prompting for GPS permissions. Used at login/registration to seed
 * the user's `preferredCurrency` when missing — so any inventory item the
 * user creates afterwards inherits the right currency automatically.
 *
 * Strategy:
 *   1) Try `expo-localization.getLocales()[0].currencyCode` (already a code).
 *   2) Fall back to deriving currency from the locale's `regionCode` via
 *      `country-state-city`.
 *   3) Fall back to USD only if neither yields a valid 3-letter code.
 *
 * This keeps the choice deterministic and offline-safe.
 */

import * as Localization from 'expo-localization';
import { Country } from 'country-state-city';

function isIso4217(code?: string | null): boolean {
  return /^[A-Z]{3}$/.test(String(code || '').trim().toUpperCase());
}

export function detectDeviceRegionCode(): string | null {
  try {
    const locales = Localization.getLocales?.() || [];
    const region = String(locales[0]?.regionCode || '').trim().toUpperCase();
    return region || null;
  } catch {
    return null;
  }
}

export function detectDeviceLanguageCode(): string | null {
  try {
    const locales = Localization.getLocales?.() || [];
    const lang = String(locales[0]?.languageCode || '').trim().toLowerCase();
    return lang || null;
  } catch {
    return null;
  }
}

export function detectDefaultCurrency(): string {
  // 1) expo-localization may already expose the currency code directly.
  try {
    const locales = Localization.getLocales?.() || [];
    const direct = String((locales[0] as any)?.currencyCode || '').trim().toUpperCase();
    if (isIso4217(direct)) return direct;
  } catch {
    // ignore
  }

  // 2) Derive from regionCode via country-state-city.
  const region = detectDeviceRegionCode();
  if (region) {
    try {
      const country = Country.getCountryByCode(region);
      const fromCountry = String((country as any)?.currency || '').trim().toUpperCase();
      if (isIso4217(fromCountry)) return fromCountry;
    } catch {
      // ignore
    }
  }

  // 3) Last resort.
  return 'USD';
}
