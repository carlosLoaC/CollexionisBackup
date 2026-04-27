import { City, Country, State } from 'country-state-city';
import { useCallback, useMemo } from 'react';

export type CountryOption = {
  key: string;
  label: string;
  currencyCode: string;
};

export type StateOption = {
  key: string;
  label: string;
};

export type CityOption = {
  key: string;
  label: string;
};

function resolveCountryLabel(countryCode: string, fallbackName: string, locale: string) {
  try {
    const displayNames = new Intl.DisplayNames([locale, 'en'], { type: 'region' });
    return displayNames.of(countryCode.toUpperCase()) || fallbackName;
  } catch {
    return fallbackName;
  }
}

function normalizeCurrency(currencyCode?: string | null) {
  const normalized = String(currencyCode || '').trim().toUpperCase();
  return normalized.length === 3 ? normalized : 'USD';
}

export function useGeographyOptions(locale: string) {
  const countries = useMemo<CountryOption[]>(() => {
    return Country.getAllCountries()
      .map((country) => {
        const code = String(country.isoCode || '').toUpperCase();
        return {
          key: code,
          label: `${resolveCountryLabel(code, country.name || code, locale)} (${code})`,
          currencyCode: normalizeCurrency((country as any).currency),
        };
      })
      .filter((entry) => Boolean(entry.key))
      .sort((left, right) => left.label.localeCompare(right.label, locale, { sensitivity: 'base' }));
  }, [locale]);

  const currencies = useMemo<string[]>(() => {
    return Array.from(new Set(countries.map((country) => country.currencyCode))).sort();
  }, [countries]);

  const getDefaultCurrencyForCountry = useCallback((countryCode?: string) => {
    const normalized = String(countryCode || '').trim().toUpperCase();
    if (!normalized) return 'USD';
    const country = Country.getCountryByCode(normalized);
    return normalizeCurrency((country as any)?.currency);
  }, []);

  const getStatesForCountry = useCallback((countryCode?: string): StateOption[] => {
    const normalized = String(countryCode || '').trim().toUpperCase();
    if (!normalized) return [];

    return State.getStatesOfCountry(normalized)
      .map((state) => ({
        key: String(state.isoCode || ''),
        label: String(state.name || state.isoCode || '').trim(),
      }))
      .filter((entry) => Boolean(entry.key) && Boolean(entry.label))
      .sort((left, right) => left.label.localeCompare(right.label, locale, { sensitivity: 'base' }));
  }, [locale]);

  const getCitiesForSelection = useCallback((countryCode?: string, stateCode?: string): CityOption[] => {
    const normalizedCountry = String(countryCode || '').trim().toUpperCase();
    if (!normalizedCountry) return [];

    const normalizedState = String(stateCode || '').trim().toUpperCase();
    const cities = normalizedState
      ? City.getCitiesOfState(normalizedCountry, normalizedState)
      : City.getCitiesOfCountry(normalizedCountry);
    const safeCities = cities || [];

    return safeCities
      .map((city) => {
        const name = String(city.name || '').trim();
        return {
          key: name,
          label: name,
        };
      })
      .filter((entry) => Boolean(entry.key))
      .sort((left, right) => left.label.localeCompare(right.label, locale, { sensitivity: 'base' }));
  }, [locale]);

  return {
    countries,
    currencies,
    getDefaultCurrencyForCountry,
    getStatesForCountry,
    getCitiesForSelection,
  };
}
