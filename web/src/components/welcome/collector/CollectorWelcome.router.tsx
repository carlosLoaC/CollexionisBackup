'use client';

import CollectorClansWelcome from './CollectorClans.welcome';
import CollectorMyShowcaseWelcome from './CollectorMyShowcase.welcome';
import CollectorPublicShowcaseWelcome from './CollectorPublicShowcase.welcome';
import CollectorSuggestWelcome from './CollectorSuggest.welcome';
import CollectorTransactionsWelcome from './CollectorTransactions.welcome';
import CollectorVotationsWelcome from './CollectorVotations.welcome';
import CollectorWikiWelcome from './CollectorWiki.welcome';
import CollectorWishlistWelcome from './CollectorWishlist.welcome';
import DashboardWelcomeCollector from './Dashboard.welcome.collector';
import HomeWelcomeCollector from './home.welcome.collector';
import MyCollectionsWelcome from './MyCollectionsWelcome';
import MyItemsWelcome from './MyItemsWelcome';
import OffersWelcomeCollector from './Offers.welcome.collector';

type Props = { pathname: string };

export default function CollectorWelcomeRouter({ pathname }: Props) {
	const normalized = pathname.toLowerCase();

	if (normalized.endsWith('/collector')) return <HomeWelcomeCollector />;
	if (normalized.endsWith('/collector/dashboard')) return <DashboardWelcomeCollector />;
	if (normalized.endsWith('/collector/clans')) return <CollectorClansWelcome />;
	if (normalized.endsWith('/collector/mycollections')) return <MyCollectionsWelcome />;
	if (normalized.endsWith('/collector/myitems')) return <MyItemsWelcome />;
	if (normalized.endsWith('/collector/myshowcase')) return <CollectorMyShowcaseWelcome />;
	if (normalized.endsWith('/collector/offers')) return <OffersWelcomeCollector />;
	if (normalized.endsWith('/collector/publicshowcase')) return <CollectorPublicShowcaseWelcome />;
	if (normalized.endsWith('/collector/suggest')) return <CollectorSuggestWelcome />;
	if (normalized.endsWith('/collector/transactions')) return <CollectorTransactionsWelcome />;
	if (normalized.endsWith('/collector/votations')) return <CollectorVotationsWelcome />;
	if (normalized.endsWith('/collector/wiki')) return <CollectorWikiWelcome />;
	if (normalized.endsWith('/collector/wishlist')) return <CollectorWishlistWelcome />;

	return <HomeWelcomeCollector />;
}
