import { z } from 'zod';

export type GeoCountry = {
  isoCode: string;
  name: string;
  phoneCode?: string;
  currency?: string;
  flag?: string;
};

export type GeoRegion = {
  countryCode: string;
  stateCode: string;
  name: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
};

export type GeoCity = {
  name: string;
  countryCode: string;
  stateCode: string;
  latitude?: string | number | null;
  longitude?: string | number | null;
};

export type ContentPlaceSearchQuery = {
  city?: string;
  countryCode?: string;
  stateCode?: string;
  type?: string;
  lat?: number;
  lng?: number;
  radiusKm?: number;
};

export type LanguageBundle = Record<string, string>;

export interface CurrencyDailyRatesResponse {
  baseCurrency: string;
  rates: Record<string, number>;
  asOf: string;
}

export interface CurrencyConvertResponse {
  amount: number;
  from: string;
  to: string;
  convertedAmount: number;
  rate: number;
}

export interface ContentPlace {
  id?: string;
  name: string;
  city?: string;
  countryCode?: string;
  stateCode?: string;
  latitude?: number | string | null;
  longitude?: number | string | null;
  [key: string]: unknown;
}

export interface ContentBootstrapResponse {
  city?: string;
  language?: string;
  countries?: GeoCountry[];
  regions?: GeoRegion[];
  [key: string]: unknown;
}

const nullableNumberLike = z.union([z.number(), z.string(), z.null()]).optional();

export const geoCountrySchema = z.object({
  isoCode: z.string().min(1),
  name: z.string().min(1),
  phoneCode: z.string().optional(),
  currency: z.string().optional(),
  flag: z.string().optional(),
});

export const geoRegionSchema = z.object({
  countryCode: z.string().min(1),
  stateCode: z.string().min(1),
  name: z.string().min(1),
  latitude: nullableNumberLike,
  longitude: nullableNumberLike,
});

export const geoCitySchema = z.object({
  name: z.string().min(1),
  countryCode: z.string().min(1),
  stateCode: z.string().min(1),
  latitude: nullableNumberLike,
  longitude: nullableNumberLike,
});

export const currencyDailyRatesResponseSchema = z.object({
  baseCurrency: z.string().min(1),
  rates: z.record(z.number()),
  asOf: z.string().min(1),
});

export const currencyConvertResponseSchema = z.object({
  amount: z.number(),
  from: z.string().min(1),
  to: z.string().min(1),
  convertedAmount: z.number(),
  rate: z.number(),
});

export const contentPlaceSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  city: z.string().optional(),
  countryCode: z.string().optional(),
  stateCode: z.string().optional(),
  latitude: nullableNumberLike,
  longitude: nullableNumberLike,
}).catchall(z.unknown());

export const contentBootstrapResponseSchema = z.object({
  city: z.string().optional(),
  language: z.string().optional(),
  countries: z.array(geoCountrySchema).optional(),
  regions: z.array(geoRegionSchema).optional(),
}).catchall(z.unknown());

export const languageBundleSchema = z.record(z.string());

export function parseLanguageBundle(value: unknown): LanguageBundle {
  return languageBundleSchema.parse(value);
}

export function parseCurrencyDailyRatesResponse(value: unknown): CurrencyDailyRatesResponse {
  return currencyDailyRatesResponseSchema.parse(value);
}

export function parseCurrencyConvertResponse(value: unknown): CurrencyConvertResponse {
  return currencyConvertResponseSchema.parse(value);
}

export function parseGeoCountries(value: unknown): GeoCountry[] {
  return z.array(geoCountrySchema).parse(value);
}

export function parseGeoRegions(value: unknown): GeoRegion[] {
  return z.array(geoRegionSchema).parse(value);
}

export function parseGeoCities(value: unknown): GeoCity[] {
  return z.array(geoCitySchema).parse(value);
}

export function parseContentPlaces(value: unknown): ContentPlace[] {
  return z.array(contentPlaceSchema).parse(value);
}

export function parseContentBootstrapResponse(value: unknown): ContentBootstrapResponse {
  return contentBootstrapResponseSchema.parse(value);
}
