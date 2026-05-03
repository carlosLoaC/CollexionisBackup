import { ClanSearchResult } from '@/components/features/Clan.searchResult';
import { CollectionSearchResult } from '@/components/features/Collection.searchResult';
import { CollectionTagSearchResult } from '@/components/features/CollectionTag.searchResult';
import { ItemSearchResult } from '@/components/features/Item.searchResult';
import { ItemVersionSearchResult } from '@/components/features/ItemVersion.searchResult';
import { OrganizationSearchResult } from '@/components/features/Organization.searchResult';
import { ProfileSearchResult } from '@/components/features/Profile.searchResult';
import { withAlpha } from '@/constants/globals';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { inventoryApi, searchApi, SearchResult, wikiApi } from '@collexionis/lib';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { TabScreen } from '@/components/ui/TabScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { useSearch } from '@/contexts/SearchContext';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
	Keyboard,
    Platform,
    StyleSheet,
    Text,
	TextInput,
    View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';

const normalizeResultType = (type: SearchResult['type'] | string): SearchResult['type'] => {
	if (type === 'publisher') return 'organization';
	if (type === 'item_version') return 'itemVersion';
	if (type === 'collection_tag') return 'collectionTag';
	if (type === 'user' || type === 'account') return 'profile';
	if (type === 'group') return 'clan';
	return type as SearchResult['type'];
};

const normalizeResults = (incoming: SearchResult[]): SearchResult[] =>
	incoming.map((result) => ({
		...result,
		type: normalizeResultType(result.type),
	}));

const SEARCH_PAGE_SIZE = 30;

export default function SearchScreen() {
	const palette = useThemePalette();
	const responsive = useCollectorResponsive();
	const insets = useSafeAreaInsets();
	const searchBarReserve = 56;
	const { user, actorId } = useAuth();
	const userId = actorId || user?.id;
	const { contentTopInset, menuHeight } = useTabLayer();
	const { query, setQuery, searchContext, setSearchContext } = useSearch();
	const searchWelcome = useTabWelcomeContent('Search');
	const [results, setResults] = useState<SearchResult[]>([]);
	const [loading, setLoading] = useState(false);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [error, setError] = useState('');
	const [keyboardHeight, setKeyboardHeight] = useState(0);
	const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
	const resultsListRef = useRef<FlatList<SearchResult>>(null);
	const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const abortControllerRef = useRef<AbortController | null>(null);
	const inFlightAddIdsRef = useRef<Set<string>>(new Set());
	const searchInputRef = useRef<TextInput>(null);
	const headerOwnerId = 'Tab:Search';

	const isQueryReady = query.trim().length >= 2;
	const isKeyboardOpen = keyboardHeight > 0;
	const searchBarBottom = isKeyboardOpen
		? keyboardHeight + 8
		: menuHeight + Math.max(8, insets.bottom);
	const layer2TopOffset = Math.max(2, responsive.gap - 4);
	const topListInset = Math.max(0, contentTopInset + layer2TopOffset);

	useEffect(() => {
		setSearchContext('Search');
	}, [setSearchContext]);

	const headerOverlay = useMemo(() => (
		<CollectorLayerHeader title="menu.items.Search" />
	), []);

	useHeaderOverlay({ ownerId: headerOwnerId, content: headerOverlay, priority: 20 });

	useEffect(() => {
		const timer = setTimeout(() => searchInputRef.current?.focus(), 120);
		return () => clearTimeout(timer);
	}, []);

	useEffect(() => {
		const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
		const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

		const showSub = Keyboard.addListener(showEvent, (event) => {
			setKeyboardHeight(Math.max(0, event.endCoordinates?.height ?? 0));
		});
		const hideSub = Keyboard.addListener(hideEvent, () => {
			setKeyboardHeight(0);
		});

		return () => {
			showSub.remove();
			hideSub.remove();
		};
	}, []);

	useEffect(() => {
		const raf = requestAnimationFrame(() => {
			resultsListRef.current?.scrollToOffset({ offset: 0, animated: false });
		});
		return () => cancelAnimationFrame(raf);
	}, [query, searchContext]);

	useEffect(() => {
		setAddedIds(new Set());
	}, [query, searchContext]);

	const loadSearchPage = async (mode: 'reset' | 'more') => {
		if (!isQueryReady) {
			setResults([]);
			setHasMore(false);
			return;
		}

		if (mode === 'more') {
			if (loading || loadingMore || !hasMore) return;
			setLoadingMore(true);
		} else {
			if (abortControllerRef.current) {
				abortControllerRef.current.abort();
			}
			abortControllerRef.current = new AbortController();
			setLoading(true);
			setError('');
		}

		try {
			const nextOffset = mode === 'more' ? results.length : 0;
			const response = await searchApi.globalSearch(
				query.trim(),
				SEARCH_PAGE_SIZE,
				mode === 'reset' ? abortControllerRef.current?.signal : undefined,
				searchContext || undefined,
				nextOffset,
			);

			if (!response || !Array.isArray(response.results)) {
				if (mode === 'reset') {
					setResults([]);
					setHasMore(false);
				}
				return;
			}

			const normalized = normalizeResults(response.results);
			setResults((prev) => (mode === 'more' ? [...prev, ...normalized] : normalized));
			setHasMore(Boolean(response.hasMore));
		} catch (err: any) {
			if (err?.name === 'AbortError') return;
			if (mode === 'more') {
				setError('No fue posible cargar más resultados.');
				return;
			}

			try {
				const data: any = await wikiApi.searchCollections(query.trim());
				const similarCollections: any[] = Array.isArray(data?.similarCollections)
					? data.similarCollections
					: Array.isArray(data)
					? data
					: [];

				const mapped: SearchResult[] = similarCollections.map((c: any) => ({
					type: 'collection',
					id: c.id,
					name: c.name,
					imageUrl: c.imageUrl || undefined,
					description: c.description || undefined,
					context: 'Coleccion',
					score: typeof c.similarity_score === 'number' ? c.similarity_score : 0,
					data: {
						type: 'collection',
						itemsCount: 0,
						year: null,
						publisherName: null,
						collectionTagName: null,
					},
				}));

				setResults(mapped);
				setHasMore(false);
				if (!mapped.length) {
					setError('No fue posible completar la búsqueda.');
				}
			} catch {
				setError('No fue posible completar la búsqueda.');
				setResults([]);
				setHasMore(false);
			}
		} finally {
			if (mode === 'more') setLoadingMore(false);
			else setLoading(false);
		}
	};

	useEffect(() => {
		if (searchTimeoutRef.current) {
			clearTimeout(searchTimeoutRef.current);
		}

		if (!isQueryReady) {
			setResults([]);
			setLoading(false);
			setLoadingMore(false);
			setHasMore(false);
			setError('');
			return;
		}

		searchTimeoutRef.current = setTimeout(async () => {
			await loadSearchPage('reset');
		}, 320);

		return () => {
			if (searchTimeoutRef.current) {
				clearTimeout(searchTimeoutRef.current);
			}
			if (abortControllerRef.current) {
				abortControllerRef.current.abort();
			}
		};
	}, [isQueryReady, query, searchContext]);

	const commitOptimisticAdd = async (
		entityId: string,
		topic: 'collections' | 'items',
		errorMessage: string,
		request: () => Promise<any>,
	) => {
		if (!userId) return;
		if (inFlightAddIdsRef.current.has(entityId)) return;

		let alreadyAdded = false;
		setAddedIds((prev) => {
			if (prev.has(entityId)) {
				alreadyAdded = true;
				return prev;
			}
			const next = new Set(prev);
			next.add(entityId);
			return next;
		});
		if (alreadyAdded) return;

		inFlightAddIdsRef.current.add(entityId);
		try {
			await request();
			emitInventoryRefresh(topic);
		} catch {
			// Roll back optimistic state if backend rejects the write.
			setAddedIds((prev) => {
				if (!prev.has(entityId)) return prev;
				const next = new Set(prev);
				next.delete(entityId);
				return next;
			});
			setError(errorMessage);
		} finally {
			inFlightAddIdsRef.current.delete(entityId);
		}
	};

	const handleAddCollection = async (collectionId: string) => {
		await commitOptimisticAdd(
			collectionId,
			'collections',
			'No fue posible agregar la colección.',
			() => inventoryApi.addCollectionToInventory({ collectionId }, { lite: true }),
		);
	};

	const handleAddItem = async (itemId: string) => {
		await commitOptimisticAdd(
			itemId,
			'items',
			'No fue posible agregar el item.',
			() => inventoryApi.addItemToInventory({ itemId }, { lite: true }),
		);
	};

	const handleAddItemVersion = async (item: SearchResult) => {
		const itemVersionData = item.data as { itemId?: string } | undefined;
		const itemId = String(itemVersionData?.itemId || '').trim();
		if (!itemId) {
			setError('No fue posible resolver el item base de esta version.');
			return;
		}
		await commitOptimisticAdd(
			item.id,
			'items',
			'No fue posible agregar la version.',
			() => inventoryApi.addItemToInventory({ itemId }, { lite: true }),
		);
	};

	const renderResult = ({ item }: { item: SearchResult }) => {
		const isAdded = addedIds.has(item.id);
		switch (item.type) {
			case 'collection':
				return (
					<CollectionSearchResult
						result={item}
						onAdd={userId ? handleAddCollection : undefined}
						isLoading={false}
						isAdded={isAdded}
					/>
				);
			case 'item':
				return (
					<ItemSearchResult
						result={item}
						onAdd={userId ? handleAddItem : undefined}
						isLoading={false}
						isAdded={isAdded}
					/>
				);
			case 'itemVersion':
				return (
					<ItemVersionSearchResult
						result={item}
						onAdd={userId ? () => handleAddItemVersion(item) : undefined}
						isLoading={false}
						isAdded={isAdded}
					/>
				);
			case 'profile':
				return <ProfileSearchResult result={item} />;
			case 'organization':
				return <OrganizationSearchResult result={item} />;
			case 'clan':
				return <ClanSearchResult result={item} />;
			case 'collectionTag':
				return <CollectionTagSearchResult result={item} />;
			default:
				return null;
		}
	};

	const filteredResults = useMemo(() => results, [results]);

	const handleLoadMore = () => {
		void loadSearchPage('more');
	};

	const listHeaderComponent = useMemo(() => {
		return (
			<>
				<View style={{ height: topListInset }} />
				{!loading && !isQueryReady ? <TabWelcome content={searchWelcome} /> : null}
				{loading ? (
					<View
						style={[
							styles.loadingRow,
							{
								marginHorizontal: Math.max(12, responsive.gutter),
								marginBottom: Math.max(8, responsive.gap),
							},
						]}
					>
						<ActivityIndicator color={palette.pastelGold} />
						<Text style={[styles.loadingText, { color: palette.collectorTextMeta }]}>Buscando...</Text>
					</View>
				) : null}
				{error ? (
					<View
						style={[
							styles.errorBox,
							{
								borderColor: palette.collectorDanger,
								marginHorizontal: Math.max(12, responsive.gutter),
								marginBottom: Math.max(8, responsive.gap),
								backgroundColor: withAlpha(palette.collectorDanger, 0.1),
							},
						]}
					>
						<Text style={{ color: palette.collectorDanger }}>{error}</Text>
					</View>
				) : null}
				{!loading && isQueryReady && filteredResults.length === 0 && !error ? (
					<TabWelcome content={searchWelcome} />
				) : null}
			</>
		);
	}, [
		error,
		filteredResults.length,
		isQueryReady,
		loading,
		palette.collectorDanger,
		palette.collectorTextMeta,
		palette.pastelGold,
		responsive.gap,
		responsive.gutter,
		searchWelcome,
		topListInset,
	]);

	return (
		<TabScreen respectLayerSpacing={false}>
			<View style={styles.container}>
				<SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
					<FlatList
						ref={resultsListRef}
						data={filteredResults}
						keyExtractor={(item) => `${item.type}-${item.id}`}
						renderItem={renderResult}
						removeClippedSubviews={false}
						ListHeaderComponent={listHeaderComponent}
						contentContainerStyle={[
							styles.resultsList,
							{
								paddingHorizontal: Math.max(12, responsive.gutter),
								paddingBottom: Math.max(26, responsive.gutter + 12),
								gap: Math.max(10, responsive.gap),
							},
						]}
						onEndReachedThreshold={0.25}
						onEndReached={handleLoadMore}
						ListFooterComponent={
							<>
								{loadingMore ? (
									<View style={styles.loadingMoreRow}>
										<ActivityIndicator color={palette.pastelGold} />
										<Text style={[styles.loadingText, { color: palette.collectorTextMeta }]}>Cargando más resultados...</Text>
									</View>
								) : null}
								<View style={{ height: Math.max(120, responsive.gutter * 4) + menuHeight + searchBarReserve }} />
							</>
						}
						keyboardShouldPersistTaps="handled"
					/>
				</SafeAreaView>

				<View style={[styles.searchBarHost, { bottom: searchBarBottom }]} pointerEvents="box-none">
					<View
						style={[
							styles.searchBar,
							{
								borderColor: palette.uiListBorder,
								backgroundColor: palette.uiListBg,
								marginHorizontal: Math.max(12, responsive.gutter),
							},
						]}
					>
						<TextInput
							ref={searchInputRef}
							value={query}
							onChangeText={setQuery}
							placeholder="Buscar en Collexionis..."
							placeholderTextColor={palette.textSecondary}
							style={[styles.searchInput, { color: palette.ivoryWhite }]}
							returnKeyType="search"
							autoCapitalize="none"
							autoCorrect={false}
							selectionColor={palette.accentGold}
						/>
					</View>
				</View>
			</View>
		</TabScreen>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: 'transparent' },
	safeArea: { flex: 1 },
	resultsList: {
		paddingHorizontal: 16,
		paddingBottom: 140,
		gap: 12,
	},
	loadingRow: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 8,
		marginHorizontal: 16,
		marginBottom: 12,
	},
	loadingMoreRow: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'center',
		gap: 8,
		marginTop: 8,
	},
	loadingText: {
		fontSize: 13,
	},
	errorBox: {
		marginHorizontal: 16,
		marginBottom: 12,
		padding: 12,
		borderRadius: 12,
		borderWidth: 1,
	},
	searchBarHost: {
		position: 'absolute',
		left: 0,
		right: 0,
		zIndex: 30,
	},
	searchBar: {
		height: 44,
		borderRadius: 999,
		borderWidth: StyleSheet.hairlineWidth,
		paddingHorizontal: 16,
		justifyContent: 'center',
	},
	searchInput: {
		fontSize: 14,
		fontWeight: '500',
		paddingVertical: 0,
	},
});
