import AsyncStorage from '@react-native-async-storage/async-storage';
import { getLocales } from 'expo-localization';
import i18next, { type i18n as I18nInstance } from 'i18next';
import type { Resource } from 'i18next';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { initReactI18next } from 'react-i18next';

import {
  FALLBACK_LOCALE,
  SUPPORTED_LOCALES,
  translations,
  type SupportedLocale,
} from '../locales/translations';

const STORAGE_KEY = '@collexionis.locale';
const BCP47_LOCALE_REGEX = /^[a-z]{2,3}(-[a-z0-9]{2,8})*$/i;

const TRANSLATION_LOCALES = Object.keys(translations) as SupportedLocale[];
const AVAILABLE_LOCALES: SupportedLocale[] = Array.from(
  new Set<SupportedLocale>([...SUPPORTED_LOCALES, ...TRANSLATION_LOCALES])
);

type TranslationParams = Record<string, string | number>;

type I18nContextValue = {
  locale: SupportedLocale;
  ready: boolean;
  availableLocales: SupportedLocale[];
  setLocale: (next: SupportedLocale) => Promise<void>;
  t: (key: string, params?: TranslationParams) => string;
};

const I18nContext = createContext<I18nContextValue | undefined>(undefined);
const i18nInstance: I18nInstance = i18next.createInstance();
let i18nInitPromise: Promise<I18nInstance> | null = null;

function normalizeLocale(raw?: string | null): SupportedLocale {
  const normalized = (raw || '').trim().toLowerCase();
  if (!normalized) return FALLBACK_LOCALE;

  if (AVAILABLE_LOCALES.includes(normalized)) {
    return normalized;
  }

  if (BCP47_LOCALE_REGEX.test(normalized)) {
    return normalized;
  }

  const short = normalized.split('-')[0];
  if (AVAILABLE_LOCALES.includes(short)) {
    return short;
  }

  if (translations[normalized]) {
    return normalized;
  }

  if (translations[short]) {
    return short;
  }

  return FALLBACK_LOCALE;
}

function getLocaleFallbackChain(locale: SupportedLocale): SupportedLocale[] {
  const normalized = normalizeLocale(locale);
  const short = normalized.split('-')[0];
  const chain = [normalized, short, FALLBACK_LOCALE];
  return Array.from(new Set(chain));
}

function getByPath(source: unknown, key: string): string | undefined {
  if (!source || typeof source !== 'object') return undefined;
  const value = key
    .split('.')
    .reduce<unknown>((acc, segment) =>
      acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[segment] : undefined
    , source);
  return typeof value === 'string' ? value : undefined;
}

function interpolate(template: string, params?: TranslationParams): string {
  if (!params) return template;
  return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, token: string) => {
    const replacement = params[token];
    return replacement === undefined || replacement === null ? '' : String(replacement);
  });
}

function humanizeTranslationKey(key: string): string {
  const lastSegment = key.split('.').pop() || key;
  const withSpaces = lastSegment
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  if (!withSpaces) return key;
  return withSpaces.charAt(0).toUpperCase() + withSpaces.slice(1);
}

function getLocalesSafely(): Array<{ languageTag?: string; languageCode?: string }> {
  try {
    const locales = getLocales();
    if (Array.isArray(locales) && locales.length > 0) {
      return locales.map((entry) => ({
        languageTag: entry.languageTag,
        languageCode: entry.languageCode ?? undefined,
      }));
    }
    const fallback = Intl.DateTimeFormat().resolvedOptions().locale;
    return fallback ? [{ languageTag: fallback }] : [];
  } catch {
    return [];
  }
}

function buildI18nResources() {
  return Object.fromEntries(
    Object.entries(translations).map(([localeCode, localeTree]) => [localeCode, { translation: localeTree }])
  ) as Resource;
}

function ensureI18nInitialized(initialLocale: SupportedLocale) {
  if (i18nInstance.isInitialized) {
    if (i18nInstance.language !== initialLocale) {
      void i18nInstance.changeLanguage(initialLocale);
    }
    return Promise.resolve(i18nInstance);
  }

  if (!i18nInitPromise) {
    i18nInitPromise = i18nInstance
      .use(initReactI18next)
      .init({
        resources: buildI18nResources(),
        lng: initialLocale,
        fallbackLng: FALLBACK_LOCALE,
        supportedLngs: AVAILABLE_LOCALES,
        nonExplicitSupportedLngs: true,
        interpolation: {
          escapeValue: false,
        },
        returnNull: false,
        returnEmptyString: false,
        ns: ['translation'],
        defaultNS: 'translation',
        react: {
          useSuspense: false,
        },
      })
      .then(() => i18nInstance);
  }

  return i18nInitPromise;
}

function detectDeviceLocale(): SupportedLocale {
  const first = getLocalesSafely()[0];
  const firstLocale = first?.languageTag || first?.languageCode;
  return normalizeLocale(firstLocale);
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [locale, setLocaleState] = useState<SupportedLocale>(FALLBACK_LOCALE);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        const stored = await AsyncStorage.getItem(STORAGE_KEY);
        const resolvedLocale = stored ? normalizeLocale(stored) : detectDeviceLocale();
        await ensureI18nInitialized(resolvedLocale);
        if (!mounted) return;
        setLocaleState(resolvedLocale);
      } catch {
        const fallbackLocale = detectDeviceLocale();
        await ensureI18nInitialized(fallbackLocale);
        if (!mounted) return;
        setLocaleState(fallbackLocale);
      } finally {
        if (mounted) setReady(true);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const setLocale = useCallback(async (next: SupportedLocale) => {
    const normalized = normalizeLocale(next);
    setLocaleState(normalized);
    await ensureI18nInitialized(normalized);
    await i18nInstance.changeLanguage(normalized).catch(() => null);
    try {
      await AsyncStorage.setItem(STORAGE_KEY, normalized);
    } catch {
      // noop
    }
  }, []);

  const t = useCallback(
    (key: string, params?: TranslationParams) => {
      const defaultValue = humanizeTranslationKey(key);
      if (i18nInstance.isInitialized) {
        const translated = i18nInstance.t(key, {
          defaultValue: key,
          ...(params || {}),
        });
        if (translated === key) {
          const chain = getLocaleFallbackChain(locale);
          const value = chain
            .map((code) => getByPath(translations[code], key))
            .find((entry) => typeof entry === 'string');
          return interpolate(value || defaultValue, params);
        }
        return translated;
      }

      const chain = getLocaleFallbackChain(locale);
      const value = chain
        .map((code) => getByPath(translations[code], key))
        .find((entry) => typeof entry === 'string');
      return interpolate(value || defaultValue, params);
    },
    [locale]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      locale,
      ready,
      availableLocales: AVAILABLE_LOCALES,
      setLocale,
      t,
    }),
    [locale, ready, setLocale, t]
  );

  // Hydration-first: do NOT render children until i18next has been initialized.
  // Otherwise the first paint calls `t()` before the instance exists and
  // user-visible strings flash through humanized fallbacks ("Menu Items
  // Library") before swapping to the real translation. The splash overlay
  // covers this gap visually — the gate only adds at most a few frames of
  // delay on cold start.
  if (!ready) {
    return null;
  }

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
  const context = useContext(I18nContext);
  if (!context) {
    throw new Error('useI18n must be used within I18nProvider');
  }
  return context;
}
