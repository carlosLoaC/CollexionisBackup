import { getRequestConfig } from 'next-intl/server';

import { getServerLocale } from './server';
import { getWebMessages } from './messages';

export default getRequestConfig(async () => {
	const locale = await getServerLocale();
	return {
		locale,
		messages: getWebMessages(locale),
		timeZone: 'UTC',
	};
});
