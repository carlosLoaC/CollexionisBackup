import { MyShowcaseCollectionList } from '@/components/features/MyShowcaseCollection.list';
import { MyShowcaseItemList } from '@/components/features/MyShowcaseItem.list';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { withAlpha } from '@/constants/globals';
import { DisplayCollection, DisplayItem, inventoryApi, TradingOfferModel, tradingApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
    Animated,
    Easing,
    LayoutAnimation,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    UIManager,
    View,
    useWindowDimensions,
} from 'react-native';

type OfferAssetDetail = {
	type?: 'collection' | 'item' | 'itemVersion';
	recordId?: string;
	name?: string;
	tagName?: string;
	collectionName?: string;
	itemNumber?: string;
	rarity?: string;
	condition?: string;
	estimatedValue?: number;
	currency?: string;
};

type ShowcaseCollectionEntry = {
	key: string;
	kind: 'collection';
	recordId: string;
	entry: DisplayCollection;
	offers: TradingOfferModel[];
};

type ShowcaseItemEntry = {
	key: string;
	kind: 'item';
	recordId: string;
	entry: DisplayItem;
	offers: TradingOfferModel[];
};

type ShowcaseEntry = ShowcaseCollectionEntry | ShowcaseItemEntry;

const formatCurrency = (value?: number, currency = 'USD', locale = 'es') => {
	const amount = Number(value ?? 0);
	if (!Number.isFinite(amount) || amount <= 0) return null;
	return new Intl.NumberFormat(locale || 'es', {
		style: 'currency',
		currency,
		maximumFractionDigits: 2,
	}).format(amount);
};

const getOfferTargetRecordId = (offer: any) =>
	String(offer?.targetRecordId || '');

const getOfferType = (offer: any) => String(offer?.offerType || 'EXCHANGE').toUpperCase();
const getOfferAmount = (offer: any) => Number(offer?.offeredAmount ?? 0) || 0;
const getOfferCurrency = (offer: any, fallback = 'USD') => String(offer?.currency || fallback);

export default function MyShowcaseScreen() {
	const palette = useThemePalette();
	const { locale, t } = useI18n();
	const { width, height } = useWindowDimensions();
	const { user, actorId, authUserId } = useAuth();
	const userId = useMemo(() => actorId || user?.actorId || null, [actorId, user?.actorId]);
	const profileAuthUserId = useMemo(() => authUserId || user?.id || null, [authUserId, user?.id]);
	const [loading, setLoading] = useState(true);
	const [refreshing, setRefreshing] = useState(false);
	const [error, setError] = useState<string | null>(null);
	const [collections, setCollections] = useState<DisplayCollection[]>([]);
	const [items, setItems] = useState<DisplayItem[]>([]);
	const [receivedOffers, setReceivedOffers] = useState<TradingOfferModel[]>([]);
	const { preferredCurrency, convertAmount, refreshCurrencyContext } = useCurrencyRates(profileAuthUserId);
	const [activeExpandedKey, setActiveExpandedKey] = useState<string | null>(null);
	const [busyRemoveKey, setBusyRemoveKey] = useState<string | null>(null);
	const [busyAcceptOfferId, setBusyAcceptOfferId] = useState<string | null>(null);
	const exitAnimMapRef = useRef<Map<string, Animated.Value>>(new Map());

	useEffect(() => {
		if (
			Platform.OS === 'android' &&
			!(globalThis as { nativeFabricUIManager?: unknown }).nativeFabricUIManager &&
			UIManager.setLayoutAnimationEnabledExperimental
		) {
			UIManager.setLayoutAnimationEnabledExperimental(true);
		}
	}, []);

	const marketStatuses = useMemo(() => new Set(['ForSale', 'ForTrade', 'ForAuction']), []);
	const isXs = width < 360;
	const isSm = width >= 360 && width < 420;
	const offersBlockMaxHeight = useMemo(() => {
		const targetByDensity = isXs ? 300 : isSm ? 360 : 440;
		const byScreen = Math.round(height * 0.58);
		return Math.max(240, Math.min(targetByDensity, byScreen));
	}, [height, isSm, isXs]);
	const offersBlockContentSpacing = useMemo(
		() => ({
			paddingVertical: isXs ? 6 : isSm ? 8 : 10,
			paddingHorizontal: isXs ? 16 : isSm ? 20 : 24,
			gap: isXs ? 1 : 2,
		}),
		[isSm, isXs],
	);
	const inlineOffersWrapSpacing = useMemo(
		() => ({
			marginTop: -2,
			marginBottom: 8,
		}),
		[],
	);

	const offersByTarget = useMemo(() => {
		const grouped = new Map<string, any[]>();
		receivedOffers.forEach((offer) => {
			const targetId = getOfferTargetRecordId(offer);
			if (!targetId) return;
			const list = grouped.get(targetId) || [];
			list.push(offer);
			grouped.set(targetId, list);
		});
		return grouped;
	}, [receivedOffers]);

	const getExitValue = useCallback((rowKey: string) => {
		const current = exitAnimMapRef.current.get(rowKey);
		if (current) return current;
		const created = new Animated.Value(1);
		exitAnimMapRef.current.set(rowKey, created);
		return created;
	}, []);

	const playExitAnimation = useCallback((rowKey: string) => {
		const value = getExitValue(rowKey);
		value.setValue(1);
		return new Promise<void>((resolve) => {
			Animated.timing(value, {
				toValue: 0,
				duration: 320,
				easing: Easing.in(Easing.cubic),
				useNativeDriver: true,
			}).start(() => resolve());
		});
	}, [getExitValue]);

	const animateListReflow = useCallback(() => {
		LayoutAnimation.configureNext({
			duration: 280,
			create: {
				type: LayoutAnimation.Types.easeInEaseOut,
				property: LayoutAnimation.Properties.opacity,
			},
			update: {
				type: LayoutAnimation.Types.easeInEaseOut,
			},
			delete: {
				type: LayoutAnimation.Types.easeInEaseOut,
				property: LayoutAnimation.Properties.opacity,
			},
		});
	}, []);

	const showcaseEntries = useMemo<ShowcaseEntry[]>(() => {
		const collectionEntries: ShowcaseCollectionEntry[] = collections.map((entry, index) => {
			const recordId = String(entry?.Id || `collection-${index}`);
			return {
				key: `collection:${recordId}`,
				kind: 'collection',
				recordId,
				entry,
				offers: offersByTarget.get(recordId) || [],
			};
		});

		const itemEntries: ShowcaseItemEntry[] = items.map((entry, index) => {
			const recordId = String(entry?.Id || `item-${index}`);
			return {
				key: `item:${recordId}`,
				kind: 'item',
				recordId,
				entry,
				offers: offersByTarget.get(recordId) || [],
			};
		});

		return [...collectionEntries, ...itemEntries];
	}, [collections, items, offersByTarget]);

	const load = useCallback(async (mode: 'initial' | 'refresh' = 'refresh') => {
		if (!userId) {
			setCollections([]);
			setItems([]);
			setReceivedOffers([]);
			setError(t('myShowcase.error.noActor'));
			setLoading(false);
			return;
		}

		try {
			if (mode === 'initial') setLoading(true);
			else setRefreshing(true);
			setError(null);

			const [rawCollections, rawItems, rawReceived] = await Promise.all([
				localFirst<any>({
					key: `@inventory/myCollections:500:${userId}`,
					fetcher: () => inventoryApi.getMyCollections(userId, 1, 500),
					staleMs: 10 * 60_000,
					force: mode === 'refresh',
				}),
				localFirst<any>({
					key: `@inventory/myItems:500:${userId}`,
					fetcher: () => inventoryApi.getMyItems(userId, 1, 500),
					staleMs: 10 * 60_000,
					force: mode === 'refresh',
				}),
				localFirst<TradingOfferModel[]>({
					key: `@trading/offersReceivedPending:${userId}`,
					fetcher: () => tradingApi.getOffersReceivedModel(userId, 'PENDING') as Promise<TradingOfferModel[]>,
					staleMs: 5 * 60_000,
					force: mode === 'refresh',
				}).catch(() => [] as TradingOfferModel[]),
			]);

			setCollections((rawCollections as any[]).filter((entry: any) => marketStatuses.has(String(entry.Status || ''))));
			setItems((rawItems as any[]).filter((entry: any) => marketStatuses.has(String(entry.Status || ''))));
			setReceivedOffers(rawReceived);
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Error al cargar vitrina');
		} finally {
			if (mode === 'initial') setLoading(false);
			setRefreshing(false);
		}
	}, [marketStatuses, userId]);

	useFocusEffect(
		useCallback(() => {
			void load('initial');
			void refreshCurrencyContext();
			return undefined;
		}, [load, refreshCurrencyContext]),
	);

	const toggleExpanded = useCallback((key: string, offersCount: number) => {
		if (offersCount <= 0) return;
		setActiveExpandedKey((prev) => (prev === key ? null : key));
	}, []);

	const removeFromShowcase = useCallback(async (kind: 'collection' | 'item', recordId: string) => {
		if (!recordId) return;
		const rowKey = `${kind}:${recordId}`;
		setBusyRemoveKey(rowKey);
		try {
			setError(null);
			animateListReflow();
			if (kind === 'collection') {
				await inventoryApi.updateUserCollection(recordId, { Status: 'Active' });
				setCollections((prev) => prev.filter((entry) => String(entry?.Id || '') !== recordId));
				emitInventoryRefresh('collections');
			} else {
				await inventoryApi.updateInventoryItem(recordId, { Status: 'Active' });
				setItems((prev) => prev.filter((entry) => String(entry?.Id || '') !== recordId));
				emitInventoryRefresh('items');
			}
			setActiveExpandedKey((prev) => (prev === rowKey ? null : prev));
		} catch (err) {
			setError(err instanceof Error ? err.message : 'No se pudo quitar de vitrina');
		} finally {
			setBusyRemoveKey(null);
		}
	}, [animateListReflow]);

	const acceptOffer = useCallback(async (offer: any) => {
		if (!userId) return;
		const offerId = String(offer?.id || '');
		if (!offerId) return;
		const targetRecordId = getOfferTargetRecordId(offer);
		const targetKind: 'collection' | 'item' | null = offer?.userCollectionId ? 'collection' : offer?.userItemId ? 'item' : null;

		setBusyAcceptOfferId(offerId);
		try {
			setError(null);
			await tradingApi.respondToOffer(offerId, { status: 'ACCEPTED' });

			if (targetRecordId && targetKind) {
				const targetKey = `${targetKind}:${targetRecordId}`;
				await playExitAnimation(targetKey);
				animateListReflow();

				if (targetKind === 'collection') {
					setCollections((prev) => prev.filter((entry) => String(entry?.Id || '') !== targetRecordId));
				} else {
					setItems((prev) => prev.filter((entry) => String(entry?.Id || '') !== targetRecordId));
				}

				setReceivedOffers((prev) => prev.filter((entry) => getOfferTargetRecordId(entry) !== targetRecordId));
				setActiveExpandedKey((prev) => (prev === targetKey ? null : prev));
				exitAnimMapRef.current.delete(targetKey);
			}

			emitInventoryRefresh('all');

			void load('refresh');
		} catch (err) {
			setError(err instanceof Error ? err.message : 'No se pudo aceptar la oferta');
		} finally {
			setBusyAcceptOfferId(null);
		}
	}, [animateListReflow, load, playExitAnimation, userId]);

	const renderOfferSection = useCallback((offer: any, index: number) => {
		const offerId = String(offer?.id || `offer-${index}`);
		const offeredDetails: OfferAssetDetail[] = Array.isArray(offer?.offeredDetails) ? offer.offeredDetails : [];
		const offerAmount = Math.max(0, getOfferAmount(offer));
		const currency = getOfferCurrency(offer, offeredDetails[0]?.currency || 'USD');
		const targetCurrency = String(preferredCurrency || currency || 'USD').toUpperCase();
		const assetsTotal = offeredDetails.reduce((sum, asset) => {
			const value = Number(asset?.estimatedValue || 0);
			if (!Number.isFinite(value)) return sum;
			const sourceCurrency = String(asset?.currency || currency || 'USD').toUpperCase();
			return sum + Math.max(0, convertAmount(value, sourceCurrency, targetCurrency));
		}, 0);
		const offerAmountConverted = convertAmount(offerAmount, currency, targetCurrency);
		const finalTotal = assetsTotal + offerAmountConverted;
		const hasMoney = offerAmount > 0;
		const offerType = getOfferType(offer);

		return (
			<View key={offerId} style={styles.offerSection}>
				{index > 0 ? (
					<View style={[styles.offerSeparator, { backgroundColor: withAlpha(palette.uiBadgeAccentText, 0.32) }]} />
				) : null}

				<View style={styles.offerHeaderRow}>
					<View
						style={[
							styles.offerIconCol,
							{ backgroundColor: withAlpha(palette.uiListHover, 0.25), borderColor: palette.uiListBorder },
						]}
					>
						<Ionicons name="swap-horizontal" size={18} color={palette.uiBadgeAccentText} />
						{hasMoney ? <Ionicons name="cash-outline" size={14} color={palette.pastelGold} /> : null}
					</View>

					<View style={styles.offerHeaderTextCol}>
						<Text style={[styles.offerHeaderTitle, { color: palette.ivoryWhite }]}>Oferta {offerType}</Text>
						<Text style={[styles.offerHeaderMeta, { color: palette.textSecondary }]}>Activos: {offeredDetails.length}</Text>
					</View>

					<Pressable
						onPress={() => void acceptOffer(offer)}
						disabled={busyAcceptOfferId === offerId}
						style={({ pressed }) => [
							styles.acceptButton,
							{
								borderColor: palette.uiBadgeBorder,
								backgroundColor: withAlpha(palette.uiBadgeBg, 0.95),
								opacity: pressed || busyAcceptOfferId === offerId ? 0.7 : 1,
							},
						]}
					>
						<Text style={[styles.acceptButtonText, { color: palette.uiBadgeAccentText }]}>
							{busyAcceptOfferId === offerId ? t('myShowcase.offer.accepting') : t('myShowcase.offer.accept')}
						</Text>
					</Pressable>
				</View>

				<View style={styles.invoiceBody}>
					{offeredDetails.map((asset, assetIndex) => {
						const assetCurrency = asset?.currency || currency;
						const value = Number(asset?.estimatedValue || 0);
						const convertedValue = convertAmount(value, String(assetCurrency || 'USD').toUpperCase(), targetCurrency);
						const valueLabel = formatCurrency(convertedValue, targetCurrency, locale);
						const assetLineName =
							asset?.type === 'item' && asset?.itemNumber
								? `${asset.itemNumber} - ${asset?.name || 'Item'}`
								: asset?.name || 'Activo';

						return (
							<View
								key={`${offerId}-asset-${asset?.recordId || assetIndex}`}
								style={[styles.assetRow, { borderColor: withAlpha(palette.uiListBorder, 0.6) }]}
							>
								<Text style={[styles.assetName, { color: palette.ivoryWhite }]} numberOfLines={2}>
									{assetLineName}
								</Text>
								<Text style={[styles.assetMeta, { color: palette.textSecondary }]}>Condición: {asset?.condition || 'N/D'}</Text>
								<Text style={[styles.assetMeta, { color: palette.uiBadgeAccentText }]}>Rareza: {asset?.rarity || 'N/D'}</Text>
								<Text style={[styles.assetValue, { color: palette.pastelGold }]}>Valor: {valueLabel || 'N/D'}</Text>
							</View>
						);
					})}

					{hasMoney ? (
						<View
							style={[
								styles.assetRow,
								styles.moneyAssetRow,
								{ borderColor: withAlpha(palette.uiBadgeAccentText, 0.45), backgroundColor: withAlpha(palette.uiBadgeBg, 0.12) },
							]}
						>
							<View style={styles.moneyHeaderRow}>
								<Ionicons name="cash-outline" size={14} color={palette.uiBadgeAccentText} />
								<Text style={[styles.assetName, { color: palette.ivoryWhite }]}>Dinero ofrecido</Text>
							</View>
							<Text style={[styles.assetValue, { color: palette.pastelGold }]}>Valor: {formatCurrency(offerAmountConverted, targetCurrency, locale) || 'N/D'}</Text>
						</View>
					) : null}

					<View style={styles.totalInlineRow}>
						<Text style={[styles.totalInlineValue, { color: palette.uiBadgeAccentText }]}>
								{formatCurrency(finalTotal, targetCurrency, locale) || 'N/D'}
						</Text>
					</View>
				</View>
			</View>
		);
		}, [acceptOffer, busyAcceptOfferId, convertAmount, locale, palette, preferredCurrency]);

	const renderShowcaseRow = useCallback((row: ShowcaseEntry) => {
		const { key, kind, recordId, entry, offers } = row;
		const sourceCurrency = String(entry.Currency || 'USD').toUpperCase();
		const rawEstimatedValue = Number(entry.CurrentEstimatedValue ?? entry.PricePaid ?? 0);
		const convertedEstimatedValue = convertAmount(rawEstimatedValue, sourceCurrency);

		if (kind === 'collection') {
			return (
				<MyShowcaseCollectionList
					id={recordId}
					name={entry.Collection?.Name || entry.Nickname || 'Collection'}
						tagName={entry.TagName || entry.CollectionTagName || undefined}
					nickname={entry.Nickname || undefined}
						imageUrl={entry.InventoryPrimaryImageUrl || entry.Collection?.PrimaryImageUrl || entry.Collection?.ImageUrl || undefined}
						manufacturer={entry.PublisherName || entry.Collection?.PublisherName || undefined}
						year={entry.Collection?.Year}
						rarity={entry.Collection?.Rarity || undefined}
					condition={entry.Condition}

					offersCount={offers.length}
					onToggle={() => toggleExpanded(key, offers.length)}
					onRemove={() => void removeFromShowcase('collection', recordId)}
					removing={busyRemoveKey === key}
				/>
			);
		}

		const details = entry.Item;
		const collectionName = details?.Collection?.Name;
		const itemNickname =
			entry.Nickname;
		const itemTag = details?.Collection?.CollectionTagName || details?.Collection?.TagName;
		return (
			<MyShowcaseItemList
				id={recordId}
				number={details?.Number ?? undefined}
				name={details?.Name || entry.Nickname || 'Item'}
				nickname={itemNickname || undefined}
				imageUrl={entry.InventoryPrimaryImageUrl || details?.ImageUrl || undefined}
				tagName={itemTag || undefined}
				collectionName={collectionName}
				publisher={details?.Collection?.PublisherName || undefined}
				rarity={details?.Rarity || undefined}
				condition={entry.Condition}
				estimatedValue={convertedEstimatedValue}
				currency={preferredCurrency}
				offersCount={offers.length}
				onToggle={() => toggleExpanded(key, offers.length)}
				onRemove={() => void removeFromShowcase('item', recordId)}
				removing={busyRemoveKey === key}
			/>
		);
	}, [busyRemoveKey, convertAmount, preferredCurrency, removeFromShowcase, toggleExpanded]);

	const router = useRouter();
	const showcaseModeChips = useMemo(
		() => [
			{
				key: 'mode-mine',
				icon: 'grid' as const,
				label: 'Mi vitrina',
				tone: 'cta' as const,
			},
			{
				key: 'mode-public',
				icon: 'storefront' as const,
				label: 'Comunidad',
				tone: 'info' as const,
				onPress: () => router.navigate('/(tabs)/PublicShowcase' as never),
			},
		],
		[router],
	);

	return (
		<ApiDataTab
			title="menu.items.MyShowcase"
			loading={loading}
			refreshing={refreshing}
			error={error}
			onRefresh={() => void load('refresh')}
			header={{ chips: showcaseModeChips }}
			contentContainerStyle={{
				paddingHorizontal: 0,
				gap: 0,
				paddingBottom: 24,
			}}
		>
			{showcaseEntries.map((row) => (
				<Animated.View
					key={row.key}
					style={{
						opacity: getExitValue(row.key),
						transform: [
							{
								scale: getExitValue(row.key).interpolate({
									inputRange: [0, 1],
									outputRange: [0.84, 1],
								}),
							},
							{
								translateY: getExitValue(row.key).interpolate({
									inputRange: [0, 1],
									outputRange: [18, 0],
								}),
							},
						],
					}}
				>
					{renderShowcaseRow(row)}
					{activeExpandedKey === row.key ? (
						<View style={[styles.offersInline, inlineOffersWrapSpacing]}>
							<ScrollView
								nestedScrollEnabled
								showsVerticalScrollIndicator={false}
								contentContainerStyle={[styles.offersBlockContent, offersBlockContentSpacing]}
								style={[styles.offersBlockScroll, { maxHeight: offersBlockMaxHeight }]}
							>
								{row.offers.map((offer, index) => renderOfferSection(offer, index))}
							</ScrollView>
						</View>
					) : null}
				</Animated.View>
			))}
		</ApiDataTab>
	);
}

const styles = StyleSheet.create({
	offersInline: {
		overflow: 'hidden',
	},
	offersBlockScroll: {
		maxHeight: 420,
	},
	offersBlockContent: {
		paddingVertical: 8,
		paddingHorizontal: 10,
		gap: 2,
	},
	offerSection: {
		gap: 8,
	},
	offerSeparator: {
		height: 1,
		marginVertical: 2,
		borderRadius: 1,
	},
	offerHeaderRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 10,
	},
	offerIconCol: {
		width: 34,
		height: 46,
		borderRadius: 10,
		borderWidth: 1,
		alignItems: 'center',
		justifyContent: 'center',
		gap: 2,
	},
	offerHeaderTextCol: {
		flex: 1,
		gap: 2,
	},
	offerHeaderTitle: {
		fontSize: 13,
		fontWeight: '700',
	},
	offerHeaderMeta: {
		fontSize: 11,
	},
	acceptButton: {
		borderWidth: 1,
		borderRadius: 10,
		paddingHorizontal: 10,
		paddingVertical: 7,
	},
	acceptButtonText: {
		fontSize: 11,
		fontWeight: '700',
	},
	invoiceBody: {
		gap: 8,
	},
	assetRow: {
		borderWidth: 1,
		borderRadius: 10,
		padding: 8,
		gap: 2,
	},
	assetName: {
		fontSize: 12,
		fontWeight: '700',
	},
	assetMeta: {
		fontSize: 11,
	},
	assetValue: {
		fontSize: 11,
		fontWeight: '700',
	},
	moneyAssetRow: {
		gap: 4,
	},
	moneyHeaderRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
	},
	totalInlineRow: {
		alignItems: 'flex-end',
	},
	totalInlineValue: {
		fontSize: 14,
		fontWeight: '800',
	},
});
