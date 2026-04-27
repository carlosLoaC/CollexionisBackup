/**
 * Shared nestjs-i18n integration for Collexionis backend services.
 *
 * Services wire this once:
 *   ImportsModule.imports = [...buildSharedI18nImports()];
 *
 * The loader reads directly from the in-memory messages exported by
 * `@collexionis/lib/i18n`, so no filesystem path juggling is required
 * between dev and production builds.
 */
import { Injectable } from '@nestjs/common';
import type { DynamicModule } from '@nestjs/common';
import {
	AcceptLanguageResolver,
	HeaderResolver,
	I18nLoader,
	I18nModule,
	QueryResolver,
	type I18nTranslation,
} from 'nestjs-i18n';

import {
	SHARED_FALLBACK_LOCALE,
	SHARED_SUPPORTED_LOCALES,
	getAllSharedMessages,
} from '../i18n';

@Injectable()
export class SharedI18nLoader extends I18nLoader {
	async languages(): Promise<string[]> {
		return [...SHARED_SUPPORTED_LOCALES];
	}

	async load(): Promise<I18nTranslation> {
		const shared = getAllSharedMessages();
		return shared as unknown as I18nTranslation;
	}
}

export function buildSharedI18nModule(): DynamicModule {
	return I18nModule.forRoot({
		fallbackLanguage: SHARED_FALLBACK_LOCALE,
		loader: SharedI18nLoader,
		loaderOptions: {},
		resolvers: [
			new QueryResolver(['lang', 'locale']),
			new HeaderResolver(['x-lang', 'x-locale']),
			AcceptLanguageResolver,
		],
	});
}

export { SHARED_FALLBACK_LOCALE, SHARED_SUPPORTED_LOCALES };
