import { WikiActivityList } from '@/components/features/WikiActivity.list';
import { CollectionSuggestForm } from '@/components/forms/CollectionSuggest.form';
import { ItemSuggestForm } from '@/components/forms/ItemSuggest.form';
import { ItemVersionSuggestForm } from '@/components/forms/ItemVersionSuggest.form';
import { useSearch } from '@/contexts/SearchContext';
import { useWiki } from '@/contexts/WikiContext';
import { emitInventoryRefresh } from '@/utils/inventory-refresh-events';
import { governanceApi, GovernanceAuditFeedEntry, inventoryApi } from '@collexionis/lib';
import { ApiDataTab } from '@/components/ui/ApiDataTab';
import { ThemedText } from '@/components/ui/themed-text';
import { useAuth } from '@/contexts/AuthContext';
import { useThemePalette } from '@/hooks/use-theme-palette';
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';

export default function WikiScreen() {
	const palette = useThemePalette();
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

	if (activePanel === 'suggest') {
		return (
			<ApiDataTab
				title="menu.items.Wiki"
				loading={false}
				header={{
					chips: [
						{
							key: 'suggest',
							icon: 'add-circle',
							label: 'Sugerir',
							tone: 'cta',
						},
						{
							key: 'feed',
							icon: 'checkmark-done',
							label: 'Feed',
							value: feedRows.length,
							tone: 'info',
							onPress: () => setActivePanel('feed'),
						},
					],
				}}
			>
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
			</ApiDataTab>
		);
	}

	return (
		<ApiDataTab
			title="menu.items.Wiki"
			loading={feedLoading}
			refreshing={feedRefreshing}
			error={feedError}
			onRefresh={() => void loadFeed('refresh')}
			header={{
				chips: [
					{
						key: 'suggest',
						icon: 'add-circle',
						label: 'Sugerir',
						tone: 'cta',
						onPress: () => setActivePanel('suggest'),
					},
					{
						key: 'approved',
						icon: 'checkmark-done',
						label: 'Feed',
						value: feedRows.length,
						tone: 'info',
					},
				],
			}}
		>
			{feedRows.map((item) => (
				<WikiActivityList key={item.id} entry={item} />
			))}
			{feedHasMore && feedRows.length > 0 ? (
				<Pressable
					onPress={() => {
						if (!feedLoadingMore && !feedLoading) void loadFeed('more');
					}}
					style={[styles.loadMoreBtn, { borderColor: palette.uiListBorder, backgroundColor: `${palette.uiListBg}99` }]}
				>
					{feedLoadingMore ? (
						<ActivityIndicator color={palette.accentGold} />
					) : (
						<ThemedText style={[styles.loadMoreText, { color: palette.textSecondary }]}>Cargar más</ThemedText>
					)}
				</Pressable>
			) : null}
		</ApiDataTab>
	);
}

const styles = StyleSheet.create({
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
});
