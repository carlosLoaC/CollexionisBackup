import { contentApi, profileApi } from '@collexionis/lib';
import { getMyProfileLocalFirst } from '@/utils/profile-local-first';
import { useCallback, useEffect, useState } from 'react';
import { detectDefaultCurrency } from '@/utils/locale-currency';

const DEFAULT_CURRENCY = 'USD';
const RATES_CACHE_TTL_MS = 5 * 60 * 1000;

/**
 * Device-locale-derived currency, computed once. Used as the seed for
 * `preferredCurrency` before the user profile finishes loading so freshly
 * created inventory items inherit the user's region currency instead of a
 * hardcoded "USD" placeholder.
 */
const DEVICE_DEFAULT_CURRENCY: string = (() => {
  try {
    return detectDefaultCurrency() || DEFAULT_CURRENCY;
  } catch {
    return DEFAULT_CURRENCY;
  }
})();

type RatesPayload = {
  baseCurrency: string;
  rates: Record<string, number>;
  provider: string;
  fetchedAt: string;
};

type CurrencyDailyResponse = {
  baseCurrency?: string;
  rates?: Record<string, number>;
  lastSyncedAt?: string;
};

let cachedBaseCurrency = DEFAULT_CURRENCY;
let cachedRates: Record<string, number> = { USD: 1 };
let cachedRatesTimestamp = 0;
let cachedProvider = 'content-service-fallback';
let cachedFetchedAt = new Date(0).toISOString();
let inflightRatesRequest: Promise<RatesPayload> | null = null;

function normalizeCurrencyCode(value?: string | null): string {
  const code = String(value || DEFAULT_CURRENCY).trim().toUpperCase();
  return code.length === 3 ? code : DEFAULT_CURRENCY;
}

function sanitizeIncomingRates(incoming?: Record<string, number>, baseCurrency?: string) {
  if (!incoming || typeof incoming !== 'object') {
    return null;
  }

  const normalizedBaseCurrency = normalizeCurrencyCode(baseCurrency || DEFAULT_CURRENCY);

  const sanitized = {
    ...Object.fromEntries(
      Object.entries(incoming)
        .filter(([, rate]) => Number.isFinite(Number(rate)) && Number(rate) > 0)
        .map(([code, rate]) => [normalizeCurrencyCode(code), Number(rate)]),
    ),
    [normalizedBaseCurrency]: 1,
  };

  return Object.keys(sanitized).length > 0 ? sanitized : null;
}

async function fetchCanonicalRates(): Promise<RatesPayload | null> {
  try {
    const payload = (await contentApi.getCurrencyDaily()) as CurrencyDailyResponse | null | undefined;
    const baseCurrency = normalizeCurrencyCode(payload?.baseCurrency);
    const rates = sanitizeIncomingRates(payload?.rates, baseCurrency);
    if (!rates) return null;

    return {
      baseCurrency,
      rates,
      provider: 'content-service',
      fetchedAt: String(payload?.lastSyncedAt || new Date().toISOString()),
    };
  } catch {
    return null;
  }
}

async function fetchRates(force = false): Promise<RatesPayload> {
  const isCacheFresh = Date.now() - cachedRatesTimestamp < RATES_CACHE_TTL_MS;
  if (!force && isCacheFresh) {
    return {
      baseCurrency: cachedBaseCurrency,
      rates: cachedRates,
      provider: cachedProvider,
      fetchedAt: cachedFetchedAt,
    };
  }

  if (!inflightRatesRequest) {
    inflightRatesRequest = (async () => {
      const nextPayload = await fetchCanonicalRates();

      try {
        if (!nextPayload) {
          return {
            baseCurrency: cachedBaseCurrency,
            rates: cachedRates,
            provider: cachedProvider,
            fetchedAt: cachedFetchedAt,
          };
        }

        cachedBaseCurrency = nextPayload.baseCurrency;
        cachedRates = nextPayload.rates;
        cachedProvider = nextPayload.provider;
        cachedFetchedAt = nextPayload.fetchedAt;
        cachedRatesTimestamp = Date.now();
        return nextPayload;
      } finally {
        inflightRatesRequest = null;
      }
    })();
  }

  return inflightRatesRequest;
}

export function useCurrencyRates(profileAuthUserId?: string | null) {
  const [preferredCurrency, setPreferredCurrency] = useState(DEVICE_DEFAULT_CURRENCY);
  const [baseCurrency, setBaseCurrency] = useState(cachedBaseCurrency);
  const [usdRates, setUsdRates] = useState<Record<string, number>>(cachedRates);
  const [ratesProvider, setRatesProvider] = useState(cachedProvider);
  const [ratesFetchedAt, setRatesFetchedAt] = useState(cachedFetchedAt);

  const loadPreferredCurrency = useCallback(async () => {
    if (!profileAuthUserId) {
      setPreferredCurrency(DEVICE_DEFAULT_CURRENCY);
      return;
    }

    try {
      const profile = await getMyProfileLocalFirst(profileAuthUserId);
      const stored = String(profile?.userSettings?.preferredCurrency || '').trim().toUpperCase();
      // If the server still carries the bare schema default ("USD") but the
      // device locale suggests another currency, prefer the device locale so
      // the UI never shows USD by accident before AuthContext finishes the
      // one-time backfill into the profile.
      if (!stored || (stored === 'USD' && DEVICE_DEFAULT_CURRENCY !== 'USD')) {
        setPreferredCurrency(DEVICE_DEFAULT_CURRENCY);
        return;
      }
      setPreferredCurrency(normalizeCurrencyCode(stored));
    } catch {
      setPreferredCurrency(DEVICE_DEFAULT_CURRENCY);
    }
  }, [profileAuthUserId]);

  const loadRates = useCallback(async (force = false) => {
    const payload = await fetchRates(force);
    setBaseCurrency(payload.baseCurrency);
    setUsdRates(payload.rates);
    setRatesProvider(payload.provider);
    setRatesFetchedAt(payload.fetchedAt);
    return payload;
  }, []);

  const refreshCurrencyContext = useCallback(async (forceRatesRefresh = false) => {
    await Promise.all([loadPreferredCurrency(), loadRates(forceRatesRefresh)]);
  }, [loadPreferredCurrency, loadRates]);

  const convertAmount = useCallback((amount: number, sourceCurrency: string, targetCurrency = preferredCurrency) => {
    if (!Number.isFinite(amount) || amount <= 0) return 0;

    const source = normalizeCurrencyCode(sourceCurrency);
    const target = normalizeCurrencyCode(targetCurrency);
    if (source === target) return amount;

    const sourceRate = source === baseCurrency ? 1 : usdRates[source];
    const targetRate = target === baseCurrency ? 1 : usdRates[target];

    if (!Number.isFinite(sourceRate) || !Number.isFinite(targetRate) || !sourceRate || !targetRate) {
      return amount;
    }

    return (amount / sourceRate) * targetRate;
  }, [baseCurrency, preferredCurrency, usdRates]);

  useEffect(() => {
    void refreshCurrencyContext();
  }, [refreshCurrencyContext]);

  return {
    preferredCurrency,
    baseCurrency,
    usdRates,
    ratesProvider,
    ratesFetchedAt,
    convertAmount,
    refreshCurrencyContext,
    normalizeCurrencyCode,
  };
}
