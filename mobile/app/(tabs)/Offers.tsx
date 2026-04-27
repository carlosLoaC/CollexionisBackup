import { OfferList } from '@/components/features/Offer.list';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { tradingApi, TradingOfferModel } from '@collexionis/lib';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useCallback, useEffect, useMemo, useState } from 'react';

export default function OffersScreen() {
	const { user, actorId, authUserId } = useAuth();
	const responsive = useCollectorResponsive();
	const profileAuthUserId = authUserId || user?.id || null;
	const { locale } = useI18n();
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [sent, setSent] = useState<TradingOfferModel[]>([]);
	const offersWelcome = useTabWelcomeContent('Offers');
	const { preferredCurrency, convertAmount, refreshCurrencyContext } = useCurrencyRates(profileAuthUserId);
	const tradingUserId = actorId || profileAuthUserId;

	const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
		if (!tradingUserId) return;
		try {
			if (mode === 'initial') setLoading(true);
			else setRefreshing(true);
			setError(null);
			const offers = await tradingApi.getMyOffersModel(tradingUserId, 1, 200).catch(() => []);
			const onlyRelevant = offers.filter((offer) => {
				const status = String(offer?.status || '').toUpperCase();
				const responseMessage = String(offer?.responseMessage || '').toLowerCase();
				return !(status === 'ACCEPTED' && responseMessage.includes('auto-accepted'));
			});
			setSent(onlyRelevant);
		} catch (e) {
			setError(e instanceof Error ? e.message : 'No se pudieron cargar ofertas');
		} finally {
			if (mode === 'initial') setLoading(false);
			setRefreshing(false);
		}
	}, [tradingUserId]);

	useEffect(() => {
		void load('initial');
		void refreshCurrencyContext();
	}, [load, refreshCurrencyContext]);

	const visibleOffers = useMemo(() => sent.slice(0, 20), [sent]);

	return (
		<ApiDataTab
			title="menu.items.Offers"
			loading={loading}
			refreshing={refreshing}
			error={error}
			onRefresh={() => void load('refresh')}
			contentContainerStyle={{
				paddingHorizontal: 0,
				gap: 0,
				paddingBottom: Math.max(18, responsive.gutter + 6),
			}}
		>
			{visibleOffers.length === 0 ? <TabWelcome content={offersWelcome} /> : visibleOffers.map((offer, idx) => {
				const sourceCurrency = String(offer?.currency || 'USD').toUpperCase();
				const sourceAmount = Number(offer?.offeredAmount ?? offer?.totalOfferedValue);
				const convertedAmount = convertAmount(sourceAmount, sourceCurrency, preferredCurrency);
				return (
				<OfferList
					key={String(offer?.id || idx)}
					id={String(offer?.id || idx)}
					targetType={offer?.targetDetail?.type === 'collection' ? 'collection' : 'item'}
					targetName={String(offer?.targetDetail?.name || (offer?.userCollectionId ? 'Colección' : 'Item'))}
					targetTag={offer?.targetDetail?.tagName}
					targetCollectionName={offer?.targetDetail?.collectionName}
					targetNumber={offer?.targetDetail?.itemNumber}
					targetImageUrl={offer?.targetDetail?.imageUrl}
					offerType={String(offer?.offerType || 'EXCHANGE')}
					status={String(offer?.status || 'PENDING')}
					offeredCount={Array.isArray(offer?.offeredDetails) ? offer.offeredDetails.length : (Array.isArray(offer?.offeredUserItemIds) ? offer.offeredUserItemIds.length : 0)}
					offeredAmount={convertedAmount}
					currency={preferredCurrency}
					locale={locale}
					createdAt={String(offer?.createdAt || '')}
				/>
				);
			})}
		</ApiDataTab>
	);
}
