import { cookies, headers } from 'next/headers';

import { normalizeSharedLocale, type SharedLocale } from '@collexionis/lib/i18n';

export { LOCALE_COOKIE } from './constants';
import { LOCALE_COOKIE } from './constants';

/**
 * Resolve the active locale for Server Components.
 * Preference order: cookie → Accept-Language → fallback.
 */
export async function getServerLocale(): Promise<SharedLocale> {
	const cookieStore = await cookies();
	const fromCookie = cookieStore.get(LOCALE_COOKIE)?.value;
	if (fromCookie) return normalizeSharedLocale(fromCookie);

	const headerStore = await headers();
	const accept = headerStore.get('accept-language') ?? '';
	const preferred = accept.split(',')[0]?.trim();
	return normalizeSharedLocale(preferred || null);
}
