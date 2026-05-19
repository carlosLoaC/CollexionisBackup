import { ClanSearchResult } from '@/components/features/Clan.searchResult';
import { CollectionSearchResult } from '@/components/features/Collection.searchResult';
import { CollectionTagSearchResult } from '@/components/features/CollectionTag.searchResult';
import { ItemSearchResult } from '@/components/features/Item.searchResult';
import { ItemVersionSearchResult } from '@/components/features/ItemVersion.searchResult';
import { OrganizationSearchResult } from '@/components/features/Organization.searchResult';
import { ProfileSearchResult } from '@/components/features/Profile.searchResult';
import { SearchResultRow } from '@/components/features/SearchResultRow';
import { ContentTransition } from '@/components/ui/ContentTransition';
import { withAlpha } from '@/constants/globals';
import { CollectorLayerHeader } from '@/components/ui/CollectorLayerHeader';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useI18n } from '@/contexts/I18nContext';
import { useCollectorResponsive } from '@/hooks/use-collector-responsive';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { inventoryApi, searchApi, SearchResult, wikiApi } from '@collexionis/lib';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { TabScreen } from '@/components/ui/TabScreen';
import { useAuth } from '@/contexts/AuthContext';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { useHeaderOverlay } from '@/hooks/use-header-overlay';
import { useSearch } from '@/contexts/SearchContext';
import { useWiki } from '@/contexts/WikiContext';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { getGlobalTabPreContentInset } from '@/utils/tab-content-inset';
import { subscribeTabPress } from '@/utils/tab-press-events';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useCallback, useMemo, useRef, useState } from 'react';
import {
    ActivityIndicator,
    FlatList,
    Keyboard,
	type KeyboardEvent,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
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

type SearchSuggestType = 'collection' | 'item' | 'collectionTag' | 'publisher';

type SearchSuggestRow = {
	kind: 'suggest';
	id: SearchSuggestType;
	icon: keyof typeof Ionicons.glyphMap;
	titleKey: string;
	descriptionKey: string;
	ctaKey: string;
};

type SearchListRow =
	| { kind: 'result'; result: SearchResult }
	| SearchSuggestRow;

// Filter type covers SearchResult types plus pseudo-types ('publisher' for organization
// filtered to publisher org-type, 'collectionType' for collection sub-grouping).
type FilterType =
	| 'all'
	| 'collection'
	| 'item'
	| 'itemVersion'
	| 'collectionTag'
	| 'publisher'
	| 'clan'
	| 'profile'
	| 'collectionType';

const FILTER_OPTIONS: { key: FilterType; tKey: string; icon: keyof typeof Ionicons.glyphMap }[] = [
	{ key: 'all', tKey: 'search.filters.all', icon: 'apps-outline' },
	{ key: 'collection', tKey: 'search.filters.collections', icon: 'albums-outline' },
	{ key: 'item', tKey: 'search.filters.items', icon: 'cube-outline' },
	{ key: 'itemVersion', tKey: 'search.filters.itemVersions', icon: 'layers-outline' },
	{ key: 'collectionTag', tKey: 'search.filters.collectionTag', icon: 'pricetag-outline' },
	{ key: 'collectionType', tKey: 'search.filters.collectionType', icon: 'shapes-outline' },
	{ key: 'publisher', tKey: 'search.filters.publisher', icon: 'business-outline' },
	{ key: 'clan', tKey: 'search.filters.clans', icon: 'shield-outline' },
	{ key: 'profile', tKey: 'search.filters.profiles', icon: 'person-outline' },
];

// Order priority for grouping results within the same name match level.
const TYPE_GROUP_ORDER: Record<SearchResult['type'], number> = {
	collection: 0,
	collectionTag: 1,
	organization: 2,
	clan: 3,
	profile: 4,
	item: 5,
	itemVersion: 6,
};

const parseItemNumberRank = (raw: unknown): number => {
	if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
	if (typeof raw === 'string') {
		const numeric = parseInt(raw.replace(/\D+/g, ''), 10);
		if (Number.isFinite(numeric)) return numeric;
	}
	return Number.MAX_SAFE_INTEGER;
};

// Match strength: 0 = exact, 1 = prefix, 2 = word-boundary, 3 = contains, 4 = none.
const computeMatchStrength = (name: string, qLower: string): number => {
	if (!qLower) return 4;
	const n = (name || '').toLowerCase().trim();
	if (!n) return 4;
	if (n === qLower) return 0;
	if (n.startsWith(qLower)) return 1;
	if (n.split(/\s+/).some((token) => token.startsWith(qLower))) return 2;
	if (n.includes(qLower)) return 3;
	return 4;
};

export default function SearchScreen() {
	const palette = useThemePalette();
	const responsive = useCollectorResponsive();
	const insets = useSafeAreaInsets();
	const { t } = useI18n();
	const router = useRouter();
	const searchBarReserve = 56;
	const { user, actorId } = useAuth();
	void user;
	const canAddToInventory = Boolean(actorId);
	const { preferredCurrency } = useCurrencyRates(user?.authUserId || user?.id || null);
	const { contentTopInset, menuHeight, screenHeight } = useTabLayer();
	const { query, setQuery, searchContext, setSearchContext, setSuggestType } = useSearch();
	const { setActivePanel } = useWiki();
	const searchWelcome = useTabWelcomeContent('Search');
	const [results, setResults] = useState<SearchResult[]>([]);
	const [loading, setLoading] = useState(false);
	const [loadingMore, setLoadingMore] = useState(false);
	const [hasMore, setHasMore] = useState(false);
	const [error, setError] = useState('');
	const [keyboardInsetBottom, setKeyboardInsetBottom] = useState(0);
	const [addedIds, setAddedIds] = useState<Set<string>>(new Set());
	const [filterType, setFilterType] = useState<FilterType>('all');
	const [filterMenuOpen, setFilterMenuOpen] = useState(false);
	// Whether the floating input bar is currently shown. Hides with the keyboard
	// per UX requirement; reappears when the user taps the floating affordance.
	const [isInputVisible, setIsInputVisible] = useState(true);
	const resultsListRef = useRef<FlatList<SearchListRow>>(null);
	const searchTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
	const abortControllerRef = useRef<AbortController | null>(null);
	const inFlightAddIdsRef = useRef<Set<string>>(new Set());
	const searchInputRef = useRef<TextInput>(null);
	const headerOwnerId = 'Tab:Search';

	const isQueryReady = query.trim().length >= 2;
	const isKeyboardOpen = keyboardInsetBottom > 0;
	const searchBarBottom = isKeyboardOpen
		? keyboardInsetBottom
		: menuHeight + Math.max(8, insets.bottom);
	const topListInset = getGlobalTabPreContentInset(contentTopInset, screenHeight);
	const horizontalGutter = Math.max(12, responsive.gutter);
	void horizontalGutter;

	const resolveKeyboardInsetBottom = useCallback((event?: KeyboardEvent): number => {
		const end = event?.endCoordinates;
		if (!end) return 0;

		// Use the keyboard's top edge in screen coordinates when available.
		// This tracks OEM keyboards that dynamically add/remove accessory rows
		// (predictions, quick actions, translator bars) after the initial show.
		const screenY = typeof end.screenY === 'number'
			? end.screenY
			: screenHeight - Math.max(0, end.height ?? 0);
		return Math.max(0, screenHeight - screenY);
	}, [screenHeight]);

	useEffect(() => {
		// Reopen the input whenever the user taps the Search tab button again.
		const unsubscribe = subscribeTabPress((tabKey) => {
			if (tabKey !== 'Search') return;
			setIsInputVisible(true);
			requestAnimationFrame(() => {
				searchInputRef.current?.focus();
			});
		});
		return unsubscribe;
	}, []);

	useEffect(() => {
		setSearchContext('Search');
	}, [setSearchContext]);

	const headerOverlay = useMemo(() => (
		<CollectorLayerHeader title="menu.items.Search" />
	), []);

	useHeaderOverlay({ ownerId: headerOwnerId, content: headerOverlay, priority: 20 });

	// Auto-focus on mount; this triggers keyboard show and keeps the bar visible.
	useEffect(() => {
		const timer = setTimeout(() => {
			searchInputRef.current?.focus();
			setIsInputVisible(true);
		}, 120);
		return () => clearTimeout(timer);
	}, []);

	useEffect(() => {
		const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
		const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';
		const changeFrameEvent = Platform.OS === 'ios' ? 'keyboardWillChangeFrame' : 'keyboardDidChangeFrame';

		const showSub = Keyboard.addListener(showEvent, (event) => {
			setKeyboardInsetBottom(resolveKeyboardInsetBottom(event));
			setIsInputVisible(true);
		});
		const changeFrameSub = Keyboard.addListener(changeFrameEvent, (event) => {
			const inset = resolveKeyboardInsetBottom(event);
			setKeyboardInsetBottom(inset);
			if (inset > 0) {
				setIsInputVisible(true);
			}
		});
		const hideSub = Keyboard.addListener(hideEvent, () => {
			setKeyboardInsetBottom(0);
			// Hide the docked input when keyboard goes away. The floating
			// reopen affordance lets the user bring it back.
			setIsInputVisible(false);
			setFilterMenuOpen(false);
		});

		return () => {
			showSub.remove();
			changeFrameSub.remove();
			hideSub.remove();
		};
	}, [resolveKeyboardInsetBottom]);

	useEffect(() => {
		const raf = requestAnimationFrame(() => {
			resultsListRef.current?.scrollToOffset({ offset: 0, animated: false });
		});
		return () => cancelAnimationFrame(raf);
	}, [query, searchContext, filterType]);

	useEffect(() => {
		setAddedIds(new Set());
	}, [query, searchContext]);

	const loadSearchPage = useCallback(async (mode: 'reset' | 'more') => {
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
				setError(t('search.errorSearch'));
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
					setError(t('search.errorSearch'));
				}
			} catch {
				setError(t('search.errorSearch'));
				setResults([]);
				setHasMore(false);
			}
		} finally {
			if (mode === 'more') setLoadingMore(false);
			else setLoading(false);
		}
	}, [isQueryReady, loading, loadingMore, hasMore, query, searchContext, results.length, t]);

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
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [isQueryReady, query, searchContext]);

	const commitOptimisticAdd = async (
		entityId: string,
		topic: 'collections' | 'items',
		errorMessage: string,
		request: () => Promise<any>,
	) => {
		if (!canAddToInventory) {
			setError(t('search.errorSearch'));
			return;
		}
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
		} catch (err) {
			setAddedIds((prev) => {
				if (!prev.has(entityId)) return prev;
				const next = new Set(prev);
				next.delete(entityId);
				return next;
			});
			const detail = err instanceof Error ? String(err.message || '').trim() : '';
			setError(detail ? `${errorMessage} ${detail}` : errorMessage);
		} finally {
			inFlightAddIdsRef.current.delete(entityId);
		}
	};

	const handleAddCollection = async (collectionId: string) => {
		await commitOptimisticAdd(
			collectionId,
			'collections',
			t('search.errorAddCollection'),
			() => inventoryApi.addCollectionToInventory({ collectionId, currency: preferredCurrency }),
		);
	};

	const handleAddItem = async (itemId: string) => {
		await commitOptimisticAdd(
			itemId,
			'items',
			t('search.errorAddItem'),
			() => inventoryApi.addItemToInventory({ itemId, currency: preferredCurrency }, { lite: true }),
		);
	};

	const handleAddItemVersion = async (item: SearchResult) => {
		const itemVersionData = item.data as { itemId?: string } | undefined;
		const itemId = String(itemVersionData?.itemId || '').trim();
		if (!itemId) {
			setError(t('search.errorAddItemVersion'));
			return;
		}
		await commitOptimisticAdd(
			item.id,
			'items',
			t('search.errorAddItemVersion'),
			() => inventoryApi.addItemToInventory({ itemId, currency: preferredCurrency }, { lite: true }),
		);
	};

	const openWikiSuggest = useCallback((type: SearchSuggestType) => {
		setSuggestType(type);
		setActivePanel('suggest');
		router.push('/(tabs)/Wiki');
	}, [router, setActivePanel, setSuggestType]);

	// Filter + sort. Filter is type-based; 'publisher' restricts organizations to
	// publisher type (when available in data); 'collectionType' shows collections
	// grouped by their declared collection-type secondary key.
	const filteredResults = useMemo(() => {
		const qLower = query.trim().toLowerCase();
		const filtered = results.filter((r) => {
			if (filterType === 'all') return true;
			if (filterType === 'collection') return r.type === 'collection';
			if (filterType === 'item') return r.type === 'item';
			if (filterType === 'itemVersion') return r.type === 'itemVersion';
			if (filterType === 'collectionTag') return r.type === 'collectionTag';
			if (filterType === 'clan') return r.type === 'clan';
			if (filterType === 'profile') return r.type === 'profile';
			if (filterType === 'publisher') {
				if (r.type !== 'organization') return false;
				const orgType = String((r.data as { organizationType?: string | null } | undefined)?.organizationType || '').toLowerCase();
				// Either explicit publisher org type, or accept any organization
				// when the field is missing (backend may not always emit it).
				return !orgType || orgType.includes('publisher') || orgType.includes('editorial');
			}
			if (filterType === 'collectionType') {
				return r.type === 'collection';
			}
			return true;
		});

		// Sort: (1) name match strength, (2) type group order,
		// (3) related-to-name boost (items whose collection matches the query),
		// (4) numeric for items, (5) score desc, (6) name asc, (7) id.
		const decorated = filtered.map((r) => {
			const directStrength = computeMatchStrength(r.name, qLower);
			const itemData = r.data as { collectionName?: string; number?: string | number } | undefined;
			const relatedName = itemData?.collectionName || '';
			const relatedStrength = computeMatchStrength(relatedName, qLower);
			const matchStrength = Math.min(directStrength, relatedStrength + 1); // related is one step weaker
			const itemNumberRank = parseItemNumberRank(itemData?.number);
			return { r, matchStrength, itemNumberRank };
		});

		decorated.sort((a, b) => {
			if (a.matchStrength !== b.matchStrength) return a.matchStrength - b.matchStrength;
			const ga = TYPE_GROUP_ORDER[a.r.type] ?? 99;
			const gb = TYPE_GROUP_ORDER[b.r.type] ?? 99;
			if (ga !== gb) return ga - gb;
			// Within the same group, items are ordered by item number ascending.
			if (a.r.type === 'item' || a.r.type === 'itemVersion') {
				if (a.itemNumberRank !== b.itemNumberRank) return a.itemNumberRank - b.itemNumberRank;
			}
			const sa = typeof a.r.score === 'number' ? a.r.score : 0;
			const sb = typeof b.r.score === 'number' ? b.r.score : 0;
			if (sa !== sb) return sb - sa;
			const na = (a.r.name || '').toLowerCase();
			const nb = (b.r.name || '').toLowerCase();
			if (na !== nb) return na < nb ? -1 : 1;
			return String(a.r.id).localeCompare(String(b.r.id));
		});

		return decorated.map((d) => d.r);
	}, [results, filterType, query]);

	const dedupedResults = useMemo(() => {
		const seen = new Set<string>();
		const deduped: SearchResult[] = [];
		for (const entry of filteredResults) {
			const key = `${entry.type}-${entry.id}`;
			if (seen.has(key)) continue;
			seen.add(key);
			deduped.push(entry);
		}
		return deduped;
	}, [filteredResults]);

	const suggestRows = useMemo<SearchSuggestRow[]>(() => ([
		{
			kind: 'suggest',
			id: 'collection',
			icon: 'albums-outline',
			titleKey: 'search.suggestRows.collection.title',
			descriptionKey: 'search.suggestRows.collection.description',
			ctaKey: 'search.suggestRows.cta',
		},
		{
			kind: 'suggest',
			id: 'item',
			icon: 'cube-outline',
			titleKey: 'search.suggestRows.item.title',
			descriptionKey: 'search.suggestRows.item.description',
			ctaKey: 'search.suggestRows.cta',
		},
		{
			kind: 'suggest',
			id: 'collectionTag',
			icon: 'pricetag-outline',
			titleKey: 'search.suggestRows.collectionTag.title',
			descriptionKey: 'search.suggestRows.collectionTag.description',
			ctaKey: 'search.suggestRows.cta',
		},
		{
			kind: 'suggest',
			id: 'publisher',
			icon: 'business-outline',
			titleKey: 'search.suggestRows.publisher.title',
			descriptionKey: 'search.suggestRows.publisher.description',
			ctaKey: 'search.suggestRows.cta',
		},
	]), []);

	const listRows = useMemo<SearchListRow[]>(() => {
		const mappedResults: SearchListRow[] = dedupedResults.map((result) => ({ kind: 'result', result }));
		if (!isQueryReady) return mappedResults;

		const filteredSuggestRows = suggestRows.filter((row) => {
			if (filterType === 'all') return true;
			if (filterType === 'collection') return row.id === 'collection';
			if (filterType === 'item') return row.id === 'item';
			if (filterType === 'collectionTag') return row.id === 'collectionTag';
			if (filterType === 'publisher') return row.id === 'publisher';
			return false;
		});

		// Always append suggestions as the last rows of the search data stream:
		// - if DB returned results -> suggestions are injected after them
		// - if DB returned none    -> suggestions are the only rows
		return [...mappedResults, ...filteredSuggestRows];
	}, [dedupedResults, filterType, isQueryReady, suggestRows]);

	const renderListRow = useCallback(({ item }: { item: SearchListRow }) => {
		if (item.kind === 'suggest') {
			return (
				<SearchResultRow
					title={t(item.titleKey)}
					subtitle={t('search.suggestRows.subtitle')}
					meta={t(item.descriptionKey)}
					placeholderText={t('search.suggestRows.placeholder')}
					actionLabel={t(item.ctaKey)}
					onActionPress={() => openWikiSuggest(item.id)}
					onPress={() => openWikiSuggest(item.id)}
				/>
			);
		}

		const result = item.result;
		const isAdded = addedIds.has(result.id);
		switch (result.type) {
			case 'collection':
				return (
					<CollectionSearchResult
						result={result}
						onAdd={canAddToInventory ? handleAddCollection : undefined}
						isLoading={false}
						isAdded={isAdded}
					/>
				);
			case 'item':
				return (
					<ItemSearchResult
						result={result}
						onAdd={canAddToInventory ? handleAddItem : undefined}
						isLoading={false}
						isAdded={isAdded}
					/>
				);
			case 'itemVersion':
				return (
					<ItemVersionSearchResult
						result={result}
						onAdd={canAddToInventory ? () => handleAddItemVersion(result) : undefined}
						isLoading={false}
						isAdded={isAdded}
					/>
				);
			case 'profile':
				return <ProfileSearchResult result={result} />;
			case 'organization':
				return <OrganizationSearchResult result={result} />;
			case 'clan':
				return <ClanSearchResult result={result} />;
			case 'collectionTag':
				return <CollectionTagSearchResult result={result} />;
			default:
				return null;
		}
	}, [addedIds, canAddToInventory, handleAddCollection, handleAddItem, handleAddItemVersion, openWikiSuggest, t]);

	const handleLoadMore = () => {
		void loadSearchPage('more');
	};

	const handleDismissInput = useCallback(() => {
		Keyboard.dismiss();
		setIsInputVisible(false);
		setFilterMenuOpen(false);
	}, []);

	const listHeaderComponent = useMemo(() => {
		return (
			<>
				<View style={{ height: topListInset }} />
				{!loading && !isQueryReady ? <TabWelcome content={searchWelcome} /> : null}
				{error ? (
					<View
						style={[
							styles.errorBox,
							{
								borderColor: palette.collectorDanger,
								marginHorizontal: 0,
								marginBottom: Math.max(8, responsive.gap),
								backgroundColor: withAlpha(palette.collectorDanger, 0.1),
							},
						]}
					>
						<Text style={{ color: palette.collectorDanger }}>{error}</Text>
					</View>
				) : null}
			</>
		);
	}, [
		error,
		isQueryReady,
		loading,
		palette.collectorDanger,
		responsive.gap,
		searchWelcome,
		topListInset,
	]);

	const activeFilterLabel = useMemo(() => {
		const opt = FILTER_OPTIONS.find((o) => o.key === filterType);
		return opt ? t(opt.tKey) : t('search.filters.all');
	}, [filterType, t]);

	return (
		<TabScreen respectLayerSpacing={false}>
			<View style={styles.container}>
				<SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
					<ContentTransition loading={loading} label={t('search.searching')} style={styles.safeArea}>
						<FlatList
							ref={resultsListRef}
							data={listRows}
							keyExtractor={(item) => item.kind === 'suggest' ? `suggest-${item.id}` : `${item.result.type}-${item.result.id}`}
							renderItem={renderListRow}
							removeClippedSubviews={false}
							ListHeaderComponent={listHeaderComponent}
							contentContainerStyle={[
								styles.resultsList,
								{
									paddingHorizontal: horizontalGutter,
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
											<Text style={[styles.loadingText, { color: palette.collectorTextMeta }]}>{t('search.searching')}</Text>
										</View>
									) : null}
									<View style={{ height: Math.max(120, responsive.gutter * 4) + menuHeight + searchBarReserve }} />
								</>
							}
							keyboardShouldPersistTaps="handled"
							onScrollBeginDrag={() => {
								if (filterMenuOpen) setFilterMenuOpen(false);
							}}
						/>
					</ContentTransition>
				</SafeAreaView>

				{/* Docked search input. Square, edge-to-edge, anchored to keyboard
				    when open or sitting just above the bottom menu when closed.
				    Reopen happens via tapping the Search tab button (no floating pill). */}
				{isInputVisible ? (
					<View style={[styles.searchBarHost, { bottom: searchBarBottom }]} pointerEvents="box-none">
						{filterMenuOpen ? (
							<Pressable
								style={StyleSheet.absoluteFill}
								onPress={() => setFilterMenuOpen(false)}
							/>
						) : null}
						{filterMenuOpen ? (
							<View
								style={[
									styles.filterPopover,
									{
										backgroundColor: withAlpha(palette.uiListBg, 0.98),
										borderColor: palette.uiListBorder,
									},
								]}
							>
								<ScrollView
									horizontal
									showsHorizontalScrollIndicator={false}
									contentContainerStyle={styles.filterChipsRow}
								>
									{FILTER_OPTIONS.map((opt) => {
										const isActive = filterType === opt.key;
										return (
											<TouchableOpacity
												key={opt.key}
												activeOpacity={0.85}
												onPress={() => {
													setFilterType(opt.key);
													setFilterMenuOpen(false);
												}}
												style={[
													styles.filterChip,
													{
														backgroundColor: isActive
															? withAlpha(palette.uiBadgeAccentText, 0.92)
															: withAlpha(palette.uiListBg, 0.6),
														borderColor: isActive
															? withAlpha(palette.uiBadgeAccentText, 0.72)
															: palette.uiListBorder,
													},
												]}
											>
												<Ionicons
													name={opt.icon}
													size={14}
													color={isActive ? palette.card : palette.ivoryWhite}
												/>
												<Text
													style={[
														styles.filterChipText,
														{ color: isActive ? palette.card : palette.ivoryWhite },
													]}
													numberOfLines={1}
												>
													{t(opt.tKey)}
												</Text>
											</TouchableOpacity>
										);
									})}
								</ScrollView>
							</View>
						) : null}

						<View
							style={[
								styles.searchBar,
								{
									borderColor: palette.uiListBorder,
									backgroundColor: palette.uiListBg,
								},
							]}
						>
							<TouchableOpacity
								onPress={() => setFilterMenuOpen((p) => !p)}
								accessibilityRole="button"
								accessibilityLabel={t('search.filterAria')}
								style={styles.searchBarIconBtn}
								hitSlop={{ top: 8, bottom: 8, left: 8, right: 4 }}
							>
								<Ionicons
									name={filterType === 'all' ? 'options-outline' : 'funnel'}
									size={20}
									color={filterType === 'all' ? palette.textSecondary : palette.uiBadgeAccentText}
								/>
								{filterType !== 'all' ? (
									<View style={[styles.filterActiveDot, { backgroundColor: palette.uiBadgeAccentText }]} />
								) : null}
							</TouchableOpacity>

							<TextInput
								ref={searchInputRef}
								value={query}
								onChangeText={setQuery}
								placeholder={
									filterType === 'all'
										? t('search.inputPlaceholder')
										: `${t('search.inputPlaceholder')} · ${activeFilterLabel}`
								}
								placeholderTextColor={palette.textSecondary}
								style={[styles.searchInput, { color: palette.ivoryWhite }]}
								returnKeyType="search"
								autoCapitalize="none"
								autoCorrect={false}
								selectionColor={palette.accentGold}
								onFocus={() => setIsInputVisible(true)}
							/>

							<TouchableOpacity
								onPress={handleDismissInput}
								accessibilityRole="button"
								accessibilityLabel={t('search.clearAria')}
								style={styles.searchBarIconBtn}
								hitSlop={{ top: 8, bottom: 8, left: 4, right: 8 }}
							>
								<Ionicons name="close" size={22} color={palette.textSecondary} />
							</TouchableOpacity>
						</View>
					</View>
				) : null}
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
		height: 48,
		borderTopWidth: StyleSheet.hairlineWidth,
		borderBottomWidth: StyleSheet.hairlineWidth,
		paddingHorizontal: 8,
		flexDirection: 'row',
		alignItems: 'center',
		gap: 4,
	},
	searchBarIconBtn: {
		width: 36,
		height: 36,
		alignItems: 'center',
		justifyContent: 'center',
		position: 'relative',
	},
	filterActiveDot: {
		position: 'absolute',
		top: 6,
		right: 6,
		width: 6,
		height: 6,
		borderRadius: 3,
	},
	searchInput: {
		flex: 1,
		fontSize: 14,
		fontWeight: '500',
		paddingVertical: 0,
	},
	filterPopover: {
		marginHorizontal: 0,
		marginBottom: 0,
		paddingVertical: 8,
		paddingHorizontal: 4,
		borderTopWidth: StyleSheet.hairlineWidth,
	},
	filterChipsRow: {
		gap: 6,
		paddingHorizontal: 4,
	},
	filterChip: {
		flexDirection: 'row',
		alignItems: 'center',
		gap: 6,
		paddingHorizontal: 12,
		paddingVertical: 6,
		borderRadius: 999,
		borderWidth: StyleSheet.hairlineWidth,
	},
	filterChipText: {
		fontSize: 12,
		fontWeight: '700',
	},
});
