import { OfferList } from '@/components/features/Offer.list';
import { QRScanner } from '@/components/inspectors/qr/QRScanner';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { tradingApi, TradingOfferModel } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { Ionicons } from '@expo/vector-icons';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { TouchableOpacity, View } from 'react-native';

export default function OffersScreen() {
	const { user, actorId, authUserId } = useAuth();
	const responsive = useCollectorResponsive();
	const profileAuthUserId = authUserId || user?.id || null;
	const { locale } = useI18n();
	const palette = useThemePalette();
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [sent, setSent] = useState<TradingOfferModel[]>([]);
	const [scannerOpen, setScannerOpen] = useState(false);
	const { preferredCurrency, convertAmount, refreshCurrencyContext } = useCurrencyRates(profileAuthUserId);
	const tradingUserId = actorId || profileAuthUserId;

	const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
		if (!tradingUserId) return;
		try {
			if (mode === 'initial') setLoading(true);
			else setRefreshing(true);
			setError(null);
			const applyOffers = (offers: TradingOfferModel[]) => {
				const onlyRelevant = offers.filter((offer) => {
					const status = String(offer?.status || '').toUpperCase();
					const responseMessage = String(offer?.responseMessage || '').toLowerCase();
					return !(status === 'ACCEPTED' && responseMessage.includes('auto-accepted'));
				});
				setSent(onlyRelevant);
			};
			const offers = await localFirst<TradingOfferModel[]>({
				key: `@trading/myOffers:${tradingUserId}`,
				fetcher: () => tradingApi.getMyOffersModel(tradingUserId, 1, 200),
				staleMs: 5 * 60_000,
				force: mode === 'refresh',
				onLocalHit: (value) => applyOffers(Array.isArray(value) ? value : []),
			}).catch(() => [] as TradingOfferModel[]);
			applyOffers(offers);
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

	const offersChips = useMemo(() => {
		const pending = sent.filter((o) => String(o?.status || '').toUpperCase() === 'PENDING').length;
		const accepted = sent.filter((o) => String(o?.status || '').toUpperCase() === 'ACCEPTED').length;
		const rejected = sent.filter((o) => String(o?.status || '').toUpperCase() === 'REJECTED').length;
		return [
			{ key: 'sent', icon: 'paper-plane' as const, label: 'Enviadas', value: sent.length, tone: 'info' as const },
			{ key: 'pending', icon: 'time' as const, label: 'Pendientes', value: pending, tone: 'warn' as const },
			{ key: 'accepted', icon: 'checkmark-circle' as const, label: 'Aceptadas', value: accepted, tone: 'success' as const },
			{ key: 'rejected', icon: 'close-circle' as const, label: 'Rechazadas', value: rejected, tone: 'info' as const },
		];
	}, [sent]);

	return (
		<>
		<ApiDataTab
			title="menu.items.Offers"
			loading={loading}
			refreshing={refreshing}
			error={error}
			onRefresh={() => void load('refresh')}
			header={{
				chips: offersChips,
				rightSlot: (
					<TouchableOpacity
						onPress={() => setScannerOpen(true)}
						style={{
							width: 36,
							height: 36,
							borderRadius: 18,
							alignItems: 'center',
							justifyContent: 'center',
							backgroundColor: palette.pastelGold,
						}}
						accessibilityRole="button"
						accessibilityLabel="Scan QR"
					>
						<Ionicons name="qr-code-outline" size={20} color={palette.background} />
					</TouchableOpacity>
				),
			}}
			contentContainerStyle={{
				paddingHorizontal: 0,
				gap: 0,
				paddingBottom: Math.max(18, responsive.gutter + 6),
			}}
		>
			{visibleOffers.map((offer, idx) => {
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
		<QRScanner
			visible={scannerOpen}
			onClose={() => setScannerOpen(false)}
			onRedeemed={() => void load('refresh')}
		/>
		</>
	);
}
