/**
 * Messages loader for next-intl on the web layer.
 *
 * Produces a deep-merged dictionary of:
 *   1. The shared lib tree (`@collexionis/lib/i18n`) — canonical cross-boundary keys.
 *   2. The web-specific tree (`web/src/locales/i18n.ts`) — landing/panel copy.
 *
 * Web keys win on collision (escape hatch for per-surface overrides).
 */
import type { AbstractIntlMessages } from 'next-intl';

import { getSharedMessages, normalizeSharedLocale, type SharedLocale } from '@collexionis/lib/i18n';

import { webTranslations } from '@/locales/i18n';

export type WebMessages = AbstractIntlMessages;

export function getWebMessages(rawLocale: string | null | undefined): WebMessages {
	const locale: SharedLocale = normalizeSharedLocale(rawLocale);
	const shared = getSharedMessages(locale) as unknown as Record<string, unknown>;
	const web = (webTranslations[locale] ?? webTranslations.es) as Record<string, unknown>;
	return deepMerge(shared, web) as WebMessages;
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
