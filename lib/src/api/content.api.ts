import { getApiBase, httpClient } from './client';
import type {
  ContentBootstrapResponse,
  ContentPlace,
  ContentPlaceSearchQuery,
  CurrencyConvertResponse,
  CurrencyDailyRatesResponse,
  GeoCity,
  GeoCountry,
  GeoRegion,
  LanguageBundle,
} from '../contracts/content.contract';
import {
  parseContentBootstrapResponse,
  parseContentPlaces,
  parseCurrencyConvertResponse,
  parseCurrencyDailyRatesResponse,
  parseGeoCities,
  parseGeoCountries,
  parseGeoRegions,
  parseLanguageBundle,
} from '../contracts/content.contract';

const base = () => getApiBase('content');

function toQuery(params: Record<string, string | number | boolean | null | undefined>) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === '') continue;
    query.set(key, String(value));
  }
  const encoded = query.toString();
  return encoded ? `?${encoded}` : '';
}

export const contentApi = {
  async getLanguageBundle(language: string, namespace: string): Promise<LanguageBundle> {
    const raw = await httpClient.get<unknown>(`${base()}/language/${encodeURIComponent(language)}/${encodeURIComponent(namespace)}`);
    return parseLanguageBundle(raw);
  },

  async getCurrencyDaily(): Promise<CurrencyDailyRatesResponse> {
    // Daily rates: cache 30 min. Cambian una vez al día.
    const raw = await httpClient.get<unknown>(`${base()}/currency/daily`, undefined, { cacheTtlMs: 30 * 60_000 });
    return parseCurrencyDailyRatesResponse(raw);
  },

  async convertCurrency(amount: number, from: string, to: string): Promise<CurrencyConvertResponse> {
    const raw = await httpClient.get<unknown>(
      `${base()}/currency/convert${toQuery({ amount, from, to })}`,
    );
    return parseCurrencyConvertResponse(raw);
  },

  async getCountries(): Promise<GeoCountry[]> {
    // Geo data: cambia rarísimo. Cache 1 hora.
    const raw = await httpClient.get<unknown>(`${base()}/geo/countries`, undefined, { cacheTtlMs: 60 * 60_000 });
    return parseGeoCountries(raw);
  },

  async getRegions(countryCode: string): Promise<GeoRegion[]> {
    const raw = await httpClient.get<unknown>(
      `${base()}/geo/regions${toQuery({ countryCode })}`,
      undefined,
      { cacheTtlMs: 60 * 60_000 },
    );
    return parseGeoRegions(raw);
  },

  async getCities(countryCode: string, stateCode: string): Promise<GeoCity[]> {
    const raw = await httpClient.get<unknown>(`${base()}/geo/cities${toQuery({ countryCode, stateCode })}`);
    return parseGeoCities(raw);
  },

  async searchPlaces(query: ContentPlaceSearchQuery): Promise<ContentPlace[]> {
    const raw = await httpClient.get<unknown>(`${base()}/geo/places${toQuery(query)}`);
    return parseContentPlaces(raw);
  },

  async getBootstrap(city?: string, language?: string): Promise<ContentBootstrapResponse> {
    const raw = await httpClient.get<unknown>(`${base()}/geo/bootstrap${toQuery({ city, language })}`);
    return parseContentBootstrapResponse(raw);
  },
};
