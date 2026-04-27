'use client';

import {
    createContext,
    useCallback,
    useContext,
    useEffect,
    useMemo,
    useState,
    type ReactNode,
} from 'react';

import {
    WEB_FALLBACK_LOCALE,
    WEB_SUPPORTED_LOCALES,
    webTranslations,
    type WebLocale,
} from '@/locales/i18n';

const STORAGE_KEY = 'collexionis-locale';

type TranslationParams = Record<string, string | number>;

type I18nContextValue = {
	locale: WebLocale;
	availableLocales: WebLocale[];
	setLocale: (locale: WebLocale) => void;
	t: (key: string, params?: TranslationParams) => string;
};

const I18nContext = createContext<I18nContextValue | undefined>(undefined);

function normalizeLocale(raw?: string | null): WebLocale {
	const short = (raw || '').toLowerCase().split('-')[0];
	if (WEB_SUPPORTED_LOCALES.includes(short as WebLocale)) {
		return short as WebLocale;
	}
	return WEB_FALLBACK_LOCALE;
}

function getByPath(source: unknown, key: string): string | undefined {
	if (!source || typeof source !== 'object') return undefined;
	const value = key
		.split('.')
		.reduce<unknown>((acc, segment) => (acc && typeof acc === 'object' ? (acc as Record<string, unknown>)[segment] : undefined), source);
	return typeof value === 'string' ? value : undefined;
}

function interpolate(template: string, params?: TranslationParams): string {
	if (!params) return template;
	return template.replace(/\{\{\s*([\w.]+)\s*\}\}/g, (_, token: string) => {
		const replacement = params[token];
		return replacement === undefined || replacement === null ? '' : String(replacement);
	});
}

export function I18nProvider({ children }: { children: ReactNode }) {
	const [locale, setLocaleState] = useState<WebLocale>(WEB_FALLBACK_LOCALE);

	useEffect(() => {
		const stored = typeof window !== 'undefined' ? window.localStorage.getItem(STORAGE_KEY) : null;
		const detected = typeof navigator !== 'undefined' ? navigator.language : WEB_FALLBACK_LOCALE;
		setLocaleState(normalizeLocale(stored || detected));
	}, []);

	useEffect(() => {
		if (typeof document !== 'undefined') {
			document.documentElement.lang = locale;
		}
		if (typeof window !== 'undefined') {
			window.localStorage.setItem(STORAGE_KEY, locale);
		}
	}, [locale]);

	const setLocale = useCallback((next: WebLocale) => {
		setLocaleState(next);
	}, []);

	const t = useCallback(
		(key: string, params?: TranslationParams) => {
			const primary = getByPath(webTranslations[locale], key);
			const fallback = getByPath(webTranslations[WEB_FALLBACK_LOCALE], key);
			return interpolate(primary || fallback || key, params);
		},
		[locale]
	);

	const value = useMemo<I18nContextValue>(
		() => ({
			locale,
			availableLocales: WEB_SUPPORTED_LOCALES,
			setLocale,
			t,
		}),
		[locale, setLocale, t]
	);

	return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n() {
	const context = useContext(I18nContext);
	if (!context) throw new Error('useI18n must be used within I18nProvider');
	return context;
}
