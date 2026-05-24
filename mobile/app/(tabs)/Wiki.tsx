import { WikiActivityList } from '@/components/features/WikiActivity.list';
import { WikiEncyclopedia } from '@/components/features/WikiEncyclopedia';
import { CollectionSuggestForm } from '@/components/forms/CollectionSuggest.form';
import { CollectionTagSuggestForm } from '@/components/forms/CollectionTagSuggest.form';
import { ItemSuggestForm } from '@/components/forms/ItemSuggest.form';
import { ItemVersionSuggestForm } from '@/components/forms/ItemVersionSuggest.form';
import { PublisherSuggestForm } from '@/components/forms/PublisherSuggest.form';
import { useSearch } from '@/contexts/SearchContext';
import { useWiki } from '@/contexts/WikiContext';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { governanceApi, GovernanceAuditFeedEntry, inventoryApi } from '@collexionis/lib';
import { localFirst } from '@/utils/local-first-cache';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import type { ContextualHeaderProps } from '@/components/ui/ContextualHeader';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useI18n } from '@/contexts/I18nContext';
import { useCurrencyRates } from '@/hooks/use-currency-rates';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

export default function WikiScreen() {
	const palette = useThemePalette();
	const insets = useSafeAreaInsets();
	const { t } = useI18n();
	const { user, actorId } = useAuth();
	const { preferredCurrency } = useCurrencyRates(user?.authUserId || user?.id || null);
	const { suggestType, setSuggestType, query } = useSearch();
	const { activePanel, setActivePanel, entityFocus, openEntity, closeEntity } = useWiki();
	const [feedRows, setFeedRows] = useState<GovernanceAuditFeedEntry[]>([]);
	const [feedLoading, setFeedLoading] = useState(true);
	const [feedRefreshing, setFeedRefreshing] = useState(false);
	const [feedLoadingMore, setFeedLoadingMore] = useState(false);
	const [feedError, setFeedError] = useState<string | null>(null);
	const [feedHasMore, setFeedHasMore] = useState(true);
	const [suggestMenuOpen, setSuggestMenuOpen] = useState(false);
	const feedPageRef = useRef(1);

	const resolvedActorId = actorId || user?.actorId || null;

	const loadFeed = useCallback(async (mode: 'initial' | 'refresh' | 'more' = 'refresh') => {
		if (!resolvedActorId) {
			setFeedRows([]);
			setFeedError('No se detectó actor autenticado para cargar actividad de Wiki.');
			setFeedLoading(false);
			setFeedRefreshing(false);
			setFeedLoadingMore(false);
			setFeedHasMore(false);
			return;
		}
		try {
			if (mode === 'initial') setFeedLoading(true);
			if (mode === 'refresh') setFeedRefreshing(true);
			if (mode === 'more') setFeedLoadingMore(true);
			if (mode !== 'more') setFeedError(null);

			const nextPage = mode === 'more' ? feedPageRef.current + 1 : 1;
			const fetchFeed = () => governanceApi.listMyAuditFeed({
				page: nextPage,
				limit: 24,
				actorId: resolvedActorId,
				approvedOnly: true,
			});
			const response = nextPage === 1
				? await localFirst<any>({
					key: `@governance/auditFeed:${resolvedActorId}`,
					fetcher: fetchFeed,
					staleMs: 10 * 60_000,
					force: mode === 'refresh',
				})
				: await fetchFeed();

			const nextItems: GovernanceAuditFeedEntry[] = Array.isArray((response as any)?.Items)
				? (response as any).Items
				: Array.isArray((response as any)?.items)
					? (response as any).items
					: Array.isArray((response as any)?.data)
						? (response as any).data
						: [];
			if (mode === 'more') {
				let appendedCount = 0;
				setFeedRows((prev) => {
					const existingIds = new Set(prev.map((row) => row.Id));
					const uniqueNextItems = nextItems.filter((row) => !existingIds.has(row.Id));
					appendedCount = uniqueNextItems.length;
					return uniqueNextItems.length > 0 ? [...prev, ...uniqueNextItems] : prev;
				});

				if (appendedCount > 0) {
					feedPageRef.current = nextPage;
				}

				setFeedHasMore(Boolean(response?.HasMore) && nextItems.length > 0 && appendedCount > 0);
			} else {
				setFeedRows(nextItems);
				feedPageRef.current = 1;
				setFeedHasMore(Boolean(response?.HasMore) && nextItems.length > 0);
			}
		} catch (e) {
			setFeedError(e instanceof Error ? e.message : 'No se pudo cargar la actividad de Wiki');
			if (mode !== 'more') {
				setFeedRows([]);
			}
		} finally {
			if (mode === 'initial') setFeedLoading(false);
			if (mode === 'refresh') setFeedRefreshing(false);
			if (mode === 'more') setFeedLoadingMore(false);
		}
	}, [resolvedActorId]);

	useEffect(() => {
		if (activePanel !== 'feed') return;
		// Only fire the initial load once per session: when the user lands
		// on the feed panel and we still don't have rows. Coming back from
		// suggest/entity panels must NOT reload — the feed list lives in
		// component state and we keep it warm so cancellations feel
		// instantaneous instead of triggering a full re-fetch.
		if (feedRows.length > 0) return;
		const timer = setTimeout(() => {
			feedPageRef.current = 1;
			void loadFeed('initial');
		}, 180);
		return () => clearTimeout(timer);
	}, [activePanel, loadFeed, feedRows.length]);

	useEffect(() => {
		if (activePanel === 'entity') {
			setSuggestMenuOpen(false);
		}
	}, [activePanel]);

	const addCollectionToInventory = async (createdCollection: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		await inventoryApi.addCollectionToInventory({ collectionId: createdCollection.id, currency: preferredCurrency });
		emitInventoryRefresh('collections');
	};

	const addItemToInventory = async (createdItem: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		await inventoryApi.addItemToInventory({ itemId: createdItem.id, currency: preferredCurrency });
		emitInventoryRefresh('items');
		emitInventoryRefresh('collections');
		emitInventoryRefresh('wishlist');
	};

	const addItemVersionToInventory = async (createdItemVersion: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		const itemId = String(createdItemVersion?.itemId || '').trim();
		if (!itemId) throw new Error('No se pudo resolver el item base de la version creada.');
		await inventoryApi.addItemToInventory({ itemId, currency: preferredCurrency });
		emitInventoryRefresh('items');
		emitInventoryRefresh('collections');
		emitInventoryRefresh('wishlist');
	};

	const onSuggestCreated = async () => {
		setSuggestMenuOpen(false);
		setActivePanel('feed');
		await loadFeed('refresh');
	};

	const openSuggestForm = (type: 'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'publisher') => {
		setSuggestType(type);
		setSuggestMenuOpen(false);
		setActivePanel('suggest');
	};

	const suggestOptions: Array<{ key: 'collection' | 'item' | 'itemVersion' | 'collectionTag' | 'publisher'; label: string }> = [
		{ key: 'collection', label: t('suggest.titleCollection') },
		{ key: 'item', label: t('suggest.titleItem') },
		{ key: 'itemVersion', label: t('suggest.titleItemVersion') },
		{ key: 'collectionTag', label: t('suggest.titleCollectionTag') },
		{ key: 'publisher', label: t('suggest.titlePublisher') },
	];

	const safeFeedRows = Array.isArray(feedRows) ? feedRows : [];

	const renderSuggestForm = () => {
		switch (suggestType) {
			case 'collection':
				return (
					<CollectionSuggestForm
						query={query}
						actorId={resolvedActorId}
						onCreateNew={onSuggestCreated}
						onAddToInventory={addCollectionToInventory}
						onCancel={() => setActivePanel('feed')}
					/>
				);
			case 'item':
				return (
					<ItemSuggestForm
						query={query}
						onCreateNew={onSuggestCreated}
						onAddToInventory={addItemToInventory}
						onCancel={() => setActivePanel('feed')}
					/>
				);
			case 'itemVersion':
				return (
					<ItemVersionSuggestForm
						query={query}
						onCreateNew={onSuggestCreated}
						onAddToInventory={addItemVersionToInventory}
						onCancel={() => setActivePanel('feed')}
					/>
				);
			case 'collectionTag':
				return (
					<CollectionTagSuggestForm
						query={query}
						onCreateNew={onSuggestCreated}
						onCancel={() => setActivePanel('feed')}
					/>
				);
			case 'publisher':
				return (
					<PublisherSuggestForm
						query={query}
						onCreateNew={onSuggestCreated}
						onCancel={() => setActivePanel('feed')}
					/>
				);
			default:
				return null;
		}
	};

	const isEntity = activePanel === 'entity' && !!entityFocus;
	const isSuggest = activePanel === 'suggest';

	const wikiHeader: ContextualHeaderProps = {
		chips: [
			{
				key: 'suggest',
				icon: 'add' as const,
				iconRotateDeg: isEntity ? 45 : 0,
				label: isEntity ? '' : t('menu.items.Suggest'),
				active: !isEntity && suggestMenuOpen,
				tone: 'cta' as const,
				onPress: isEntity ? closeEntity : () => setSuggestMenuOpen((prev) => !prev),
			},
		],
	};

	const suggestContextMenu = suggestMenuOpen ? (
		<Modal transparent animationType="fade" visible onRequestClose={() => setSuggestMenuOpen(false)}>
			<Pressable style={styles.dropdownBackdrop} onPress={() => setSuggestMenuOpen(false)}>
				<Pressable
					onPress={(event) => event.stopPropagation()}
					style={[
						styles.dropdownMenu,
						{
							marginTop: Math.max(insets.top + 58, 80),
							borderColor: palette.uiListBorder,
							backgroundColor: palette.uiListBg,
						},
					]}
				>
					{suggestOptions.map((entry) => {
						// Dropdown options are always shown neutral. Highlighting
						// the previously chosen suggest type leaks state across
						// the menu and visually pre-selects an option the user
						// did not intend to pick this time around.
						return (
							<Pressable
								key={entry.key}
								onPress={() => openSuggestForm(entry.key)}
								style={[styles.dropdownMenuItem, { borderColor: 'transparent' }]}
							>
								<ThemedText style={[styles.dropdownMenuText, { color: palette.ivoryWhite }]}>
									{entry.label}
								</ThemedText>
							</Pressable>
						);
					})}
				</Pressable>
			</Pressable>
		</Modal>
	) : null;

	const renderPanelBody = () => {
		if (isEntity) {
			return (
				<WikiEncyclopedia
					focus={entityFocus!}
					onOpenEntity={openEntity}
					onClose={closeEntity}
				/>
			);
		}
		if (isSuggest) {
			return (
				<>
					{renderSuggestForm()}
					{suggestContextMenu}
				</>
			);
		}
		return (
			<>
				{safeFeedRows.map((item) => (
					<WikiActivityList key={item.Id} entry={item} onPress={openEntity} />
				))}
				{feedLoadingMore ? (
					<View style={styles.endLoader}>
						<ActivityIndicator color={palette.accentGold} />
					</View>
				) : null}
				{suggestContextMenu}
			</>
		);
	};

	const isFeedPanel = !isEntity && !isSuggest;

	return (
		<ApiDataTab
			title="menu.items.Wiki"
			loading={isFeedPanel ? feedLoading : false}
			refreshing={isFeedPanel ? feedRefreshing : false}
			error={isFeedPanel ? feedError : null}
			onRefresh={isFeedPanel ? () => void loadFeed('refresh') : undefined}
			header={wikiHeader}
			onEndReached={isFeedPanel ? () => {
				if (!feedHasMore) return;
				if (feedLoadingMore || feedLoading || feedRefreshing) return;
				if (safeFeedRows.length === 0) return;
				void loadFeed('more');
			} : undefined}
		>
			{renderPanelBody()}
		</ApiDataTab>
	);
}

const styles = StyleSheet.create({
	dropdownBackdrop: {
		flex: 1,
		backgroundColor: 'transparent',
		paddingHorizontal: 14,
		alignItems: 'flex-end',
	},
	dropdownMenu: {
		borderWidth: 1,
		borderRadius: 16,
		paddingVertical: 10,
		paddingHorizontal: 8,
		gap: 8,
		minWidth: 220,
		maxWidth: 280,
		shadowColor: '#000',
		shadowOpacity: 0.18,
		shadowRadius: 18,
		shadowOffset: { width: 0, height: 10 },
		elevation: 14,
	},
	dropdownMenuItem: {
		borderWidth: 1,
		borderRadius: 12,
		paddingVertical: 10,
		paddingHorizontal: 12,
	},
	dropdownMenuText: {
		fontSize: 13,
		fontWeight: '600',
	},
	loadMoreBtn: {
		marginTop: 8,
		borderWidth: 1,
		borderRadius: 10,
		paddingVertical: 12,
		alignItems: 'center',
	},
	loadMoreText: {
		fontSize: 13,
		fontWeight: '600',
	},
	endLoader: {
		paddingVertical: 16,
		alignItems: 'center',
	},
});
