/**
 * Shared i18n foundation for Collexionis.
 *
 * Single source of truth for cross-boundary strings that must render consistently
 * across web, mobile, and backend services (emails, economy, legal, common).
 *
 * Canonical locales: es (fallback), en, pt.
 * Layer-specific locales (mobile extended set, web page copy) continue to live
 * in each layer's own i18n tree and are deep-merged with this shared namespace.
 */
import esMessages from './locales/es.json';
import enMessages from './locales/en.json';
import ptMessages from './locales/pt.json';

export const SHARED_FALLBACK_LOCALE = 'es' as const;
export const SHARED_SUPPORTED_LOCALES = ['es', 'en', 'pt'] as const;
export type SharedLocale = (typeof SHARED_SUPPORTED_LOCALES)[number];

export type SharedMessages = typeof esMessages;

const SHARED_MESSAGES: Record<SharedLocale, SharedMessages> = {
	es: esMessages as SharedMessages,
	en: enMessages as SharedMessages,
	pt: ptMessages as SharedMessages,
};

/**
 * Return the shared messages tree for a given locale.
 * Unknown/partial BCP-47 tags are normalized (e.g. `es-CO` → `es`).
 * Unsupported locales fall back to Spanish.
 */
export function getSharedMessages(locale: string | null | undefined): SharedMessages {
	const normalized = normalizeSharedLocale(locale);
	return SHARED_MESSAGES[normalized];
}

export function normalizeSharedLocale(locale: string | null | undefined): SharedLocale {
	if (!locale) return SHARED_FALLBACK_LOCALE;
	const lower = locale.toLowerCase();
	if ((SHARED_SUPPORTED_LOCALES as readonly string[]).includes(lower)) {
		return lower as SharedLocale;
	}
	const short = lower.split('-')[0];
	if ((SHARED_SUPPORTED_LOCALES as readonly string[]).includes(short)) {
		return short as SharedLocale;
	}
	return SHARED_FALLBACK_LOCALE;
}

/**
 * Return all shared locales at once. Useful for runtime providers
 * (next-intl messages loader, i18next resources, nestjs-i18n loader).
 */
export function getAllSharedMessages(): Record<SharedLocale, SharedMessages> {
	return SHARED_MESSAGES;
}

/**
 * Deep-merge helper: layers a locale-specific tree (e.g. mobile-only keys)
 * on top of the shared tree. Layer keys win when present.
 */
export function mergeWithSharedMessages<T extends Record<string, unknown>>(
	locale: string | null | undefined,
	layer: T
): SharedMessages & T {
	const base = getSharedMessages(locale) as unknown as Record<string, unknown>;
	return deepMerge(base, layer) as SharedMessages & T;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
	return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function deepMerge(
	base: Record<string, unknown>,
	layer: Record<string, unknown>
): Record<string, unknown> {
	const out: Record<string, unknown> = { ...base };
	for (const [key, value] of Object.entries(layer)) {
		const existing = out[key];
		if (isPlainObject(existing) && isPlainObject(value)) {
			out[key] = deepMerge(existing, value);
		} else {
			out[key] = value;
		}
	}
	return out;
}

/**
 * Interpolation helper compatible with ICU-style single braces (`{name}`).
 * Use only as a last-resort fallback — prefer library-native interpolation
 * (next-intl MessageFormat, i18next `{{var}}`, nestjs-i18n `{var}`).
 */
export function interpolate(template: string, params?: Record<string, string | number>): string {
	if (!params) return template;
	return template.replace(/\{\s*([\w.]+)\s*\}/g, (_, token: string) => {
		const value = params[token];
		return value === undefined || value === null ? '' : String(value);
	});
}

export { esMessages, enMessages, ptMessages };
