import { WikiActivityList } from '@/components/features/WikiActivity.list';
import { CollectionSuggestForm } from '@/components/forms/CollectionSuggest.form';
import { ItemSuggestForm } from '@/components/forms/ItemSuggest.form';
import { ItemVersionSuggestForm } from '@/components/forms/ItemVersionSuggest.form';
import { useSearch } from '@/contexts/SearchContext';
import { useTabLayer } from '@/contexts/TabLayerContext';
import { useWiki } from '@/contexts/WikiContext';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { governanceApi, GovernanceAuditFeedEntry, inventoryApi } from '@collexionis/lib';
import { TabWelcome } from '@/components/welcome/TabWelcome';
import { TabLoadingState } from '@/components/ui/TabLoadingState';
import { TabScreen } from '@/components/ui/TabScreen';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useTabWelcomeContent } from '@/hooks/use-tab-welcome-content';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function WikiScreen() {
	const palette = useThemePalette();
	const { contentTopInset, menuHeight } = useTabLayer();
	const { user, actorId } = useAuth();
	const { suggestType, setSuggestType, query } = useSearch();
	const { activePanel, setActivePanel } = useWiki();
	const [feedRows, setFeedRows] = useState<GovernanceAuditFeedEntry[]>([]);
	const [feedLoading, setFeedLoading] = useState(true);
	const [feedRefreshing, setFeedRefreshing] = useState(false);
	const [feedLoadingMore, setFeedLoadingMore] = useState(false);
	const [feedError, setFeedError] = useState<string | null>(null);
	const [feedHasMore, setFeedHasMore] = useState(true);
	const feedPageRef = useRef(1);
	const onEndReachedCalledDuringMomentumRef = useRef(true);
	const wikiWelcome = useTabWelcomeContent('Wiki');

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
			const response = await governanceApi.listMyAuditFeed({
				page: nextPage,
				limit: 24,
				actorId: resolvedActorId,
				approvedOnly: true,
			});

			const nextItems = response.items;
			if (mode === 'more') {
				let appendedCount = 0;
				setFeedRows((prev) => {
					const existingIds = new Set(prev.map((row) => row.id));
					const uniqueNextItems = nextItems.filter((row) => !existingIds.has(row.id));
					appendedCount = uniqueNextItems.length;
					return uniqueNextItems.length > 0 ? [...prev, ...uniqueNextItems] : prev;
				});

				if (appendedCount > 0) {
					feedPageRef.current = nextPage;
				}

				setFeedHasMore(Boolean(response?.hasMore) && nextItems.length > 0 && appendedCount > 0);
			} else {
				setFeedRows(nextItems);
				feedPageRef.current = 1;
				setFeedHasMore(Boolean(response?.hasMore) && nextItems.length > 0);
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
		const timer = setTimeout(() => {
			feedPageRef.current = 1;
			void loadFeed('initial');
		}, 180);
		return () => clearTimeout(timer);
	}, [activePanel, loadFeed]);

	const addCollectionToInventory = async (createdCollection: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		await inventoryApi.addCollectionToInventory({ collectionId: createdCollection.id });
		emitInventoryRefresh('collections');
	};

	const addItemToInventory = async (createdItem: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		await inventoryApi.addItemToInventory({ itemId: createdItem.id });
		emitInventoryRefresh('items');
		emitInventoryRefresh('collections');
		emitInventoryRefresh('wishlist');
	};

	const addItemVersionToInventory = async (createdItemVersion: any) => {
		if (!resolvedActorId) throw new Error('No se detectó usuario autenticado.');
		const itemId = String(createdItemVersion?.itemId || '').trim();
		if (!itemId) throw new Error('No se pudo resolver el item base de la version creada.');
		await inventoryApi.addItemToInventory({ itemId });
		emitInventoryRefresh('items');
		emitInventoryRefresh('collections');
		emitInventoryRefresh('wishlist');
	};

	const onSuggestCreated = async () => {
		setActivePanel('feed');
		await loadFeed('refresh');
	};

	const feedRefreshControl = (
		<RefreshControl
			refreshing={feedRefreshing}
			onRefresh={() => {
				void loadFeed('refresh');
			}}
			tintColor={palette.accentGold}
		/>
	);

	const listHeaderSpacer = useMemo(() => <View style={{ height: contentTopInset }} />, [contentTopInset]);
	const listFooterSpacer = useMemo(() => <View style={{ height: menuHeight }} />, [menuHeight]);

	const renderFeedPanel = () => {
		if (feedLoading) {
			return <TabLoadingState />;
		}

		if (feedRows.length === 0 && !feedError) {
			return (
				<ScrollView
					contentContainerStyle={styles.content}
					showsVerticalScrollIndicator={false}
					refreshControl={feedRefreshControl}
				>
					<View style={{ height: contentTopInset }} />
					<TabWelcome content={wikiWelcome} />
					<View style={{ height: menuHeight }} />
				</ScrollView>
			);
		}

		return (
			<FlatList
				data={feedRows}
				showsVerticalScrollIndicator={false}
				refreshControl={feedRefreshControl}
				onMomentumScrollBegin={() => {
					onEndReachedCalledDuringMomentumRef.current = false;
				}}
				onEndReachedThreshold={0.2}
				onEndReached={() => {
					if (onEndReachedCalledDuringMomentumRef.current) return;
					onEndReachedCalledDuringMomentumRef.current = true;
					if (!feedLoadingMore && !feedLoading && feedHasMore && feedRows.length >= 24) {
						void loadFeed('more');
					}
				}}
				keyExtractor={(item) => item.id}
				renderItem={({ item }) => <WikiActivityList entry={item} />}
				contentContainerStyle={styles.listContentContainer}
				ListHeaderComponent={
					<>
						{listHeaderSpacer}
						{feedError ? (
							<ThemedText style={[styles.errorText, { color: palette.destructive }]}>{feedError}</ThemedText>
						) : null}
					</>
				}
				ListFooterComponent={
					<>
						{listFooterSpacer}
					</>
				}
			/>
		);
	};

	const renderSuggestPanel = () => (
		<ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
			<View style={{ height: contentTopInset }} />

			<View style={styles.selectorRow}>
				{[
					{ key: 'collection', label: 'Colección' },
					{ key: 'item', label: 'Item' },
					{ key: 'itemVersion', label: 'Versión' },
				].map((entry) => {
					const active = suggestType === entry.key;
					return (
						<Pressable
							key={entry.key}
							onPress={() => setSuggestType(entry.key as 'collection' | 'item' | 'itemVersion')}
							style={[
								styles.selectorButton,
								{
									borderColor: active ? palette.accentGold : palette.uiListBorder,
									backgroundColor: active ? palette.accentGold : `${palette.uiListBg}99`,
								},
							]}
						>
							<ThemedText style={[styles.selectorText, { color: active ? palette.accentForeground : palette.textSecondary }]}>{entry.label}</ThemedText>
						</Pressable>
					);
				})}
			</View>

			{suggestType === 'collection' ? (
				<CollectionSuggestForm
					query={query}
					actorId={resolvedActorId}
					onCreateNew={onSuggestCreated}
					onAddToInventory={addCollectionToInventory}
					onCancel={() => setActivePanel('feed')}
				/>
			) : null}

			{suggestType === 'item' ? (
				<ItemSuggestForm
					query={query}
					onCreateNew={onSuggestCreated}
					onAddToInventory={addItemToInventory}
					onCancel={() => setActivePanel('feed')}
				/>
			) : null}

			{suggestType === 'itemVersion' ? (
				<ItemVersionSuggestForm
					query={query}
					onCreateNew={onSuggestCreated}
					onAddToInventory={addItemVersionToInventory}
					onCancel={() => setActivePanel('feed')}
				/>
			) : null}

			<View style={{ height: menuHeight }} />
		</ScrollView>
	);

	return (
		<TabScreen respectLayerSpacing={false}>
			<View style={styles.container}>
				<SafeAreaView style={styles.safeArea} edges={['left', 'right']}>
					{activePanel === 'feed' ? renderFeedPanel() : null}
					{activePanel === 'suggest' ? renderSuggestPanel() : null}
				</SafeAreaView>
			</View>
		</TabScreen>
	);
}

const styles = StyleSheet.create({
	container: { flex: 1, backgroundColor: 'transparent' },
	safeArea: { flex: 1 },
	content: { paddingHorizontal: 16, paddingBottom: 40, gap: 12 },
	listContentContainer: {
		paddingTop: 2,
		paddingBottom: 120,
	},
	selectorRow: {
		flexDirection: 'row',
		gap: 8,
		flexWrap: 'wrap',
		justifyContent: 'center',
	},
	selectorButton: {
		borderWidth: 1,
		borderRadius: 10,
		paddingVertical: 10,
		paddingHorizontal: 8,
		alignItems: 'center',
		minWidth: 108,
	},
	selectorText: {
		fontSize: 12,
		fontWeight: '700',
	},
	listStack: {
		gap: 8,
	},
	repoSection: {
		gap: 8,
		marginBottom: 12,
	},
	errorText: { fontSize: 13 },
	emptyText: { fontSize: 13 },
});
