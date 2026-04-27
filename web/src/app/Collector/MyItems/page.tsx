'use client';

import { ItemCard } from '@/components/features/Item.card';
import { ItemList } from '@/components/features/Item.list';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { inventoryApi } from '@collexionis/lib';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

type ViewMode = 'card' | 'list';

const normalizeCopy = (copy: any) => ({
	id: String(copy?.id || ''),
	itemId: String(copy?.itemId || copy?.item?.id || ''),
	nickname: copy?.nickname,
	condition: copy?.condition,
	status: copy?.status,
	quantity: copy?.quantity,
	item: copy?.item,
});

export default function MyItemsPage() {
	const router = useRouter();
	const { setInspectorData } = useInspector();
	const [viewMode, setViewMode] = useState<ViewMode>('card');
	const [loading, setLoading] = useState(true);
	const [error, setError] = useState<string | null>(null);
	const [items, setItems] = useState<any[]>([]);

	const { authUserId: actorId, isLoading: actorLoading } = useActorId();

	const fetchItems = useCallback(async () => {
		if (actorLoading) return;
		if (!actorId) {
			setItems([]);
			setLoading(false);
			return;
		}

		try {
			setLoading(true);
			setError(null);
			const itemsList = (await inventoryApi.getMyItems(actorId, 1, 24)).map(normalizeCopy);
			// Agrupar por itemId para mostrar copias reales en un solo card/list
			const groupedMap = new Map<string, any[]>();
			itemsList.forEach((row: any) => {
				const resolvedItemId = String(row.itemId || row.item?.id || '');
				if (!resolvedItemId) return;
				if (!groupedMap.has(resolvedItemId)) groupedMap.set(resolvedItemId, []);
				groupedMap.get(resolvedItemId)!.push(row);
			});
			const grouped = Array.from(groupedMap.values()).map((copies) => ({
				...copies[0],
				copiesCount: copies.length,
				allCopies: copies,
			}));
			setItems(grouped);
		} catch (err) {
			setError(err instanceof Error ? err.message : 'Error al cargar tus items');
			setItems([]);
		} finally {
			setLoading(false);
		}
	}, [actorId]);

	useEffect(() => {
		if (actorLoading) {
			setLoading(true);
		}
	}, [actorLoading]);

	useEffect(() => {
		fetchItems();
	}, [fetchItems]);

	useEffect(() => {
		const handleItemsChanged = () => {
			fetchItems();
		};
		if (typeof window !== 'undefined') {
			window.addEventListener('inventory:items-changed', handleItemsChanged);
			return () => window.removeEventListener('inventory:items-changed', handleItemsChanged);
		}
		return undefined;
	}, [fetchItems]);

	const hasItems = (items?.length || 0) > 0;

	const selectItem = useCallback(
		(userItemGroup: any) => {
			const allCopies = userItemGroup.allCopies || [userItemGroup];
			const item = userItemGroup.item || allCopies[0]?.item;
			const itemId = String(userItemGroup.itemId || item?.id || '');
			if (!itemId) return;

			setInspectorData({
				kind: 'item',
				id: itemId,
				itemId,
				userItemId: allCopies[0]?.id,
				name: item?.name,
				number: item?.number,
				imageUrl: item?.imageUrl,
				rarity: item?.rarity,
				collection: item?.collection
					? {
						id: item.collection?.id,
						name: item.collection?.name,
					}
					: undefined,
				userItems: allCopies.map((copy: any, idx: number) => ({
					id: copy.id,
					nickname: copy.nickname || `copia ${idx + 1}`,
					condition: copy.condition,
					status: copy.status,
					quantity: copy.quantity,
				})),
				activeCopyIndex: 0,
			});
		},
		[setInspectorData]
	);

	return (
		<section className="space-y-6 pb-10">
			<ExplorerHeader
				title="Mis ítems"
				viewMode={viewMode}
				onViewModeChange={(mode) => setViewMode(mode as ViewMode)}
				showChecklist={false}
			/>

			{error && (
				<div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
					{error}
				</div>
			)}

			{/* Content */}
			{!loading && !hasItems ? (
				<div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/10 p-8 text-sm text-muted-foreground">
					No tienes ítems activos aún.
				</div>
			) : viewMode === 'card' ? (
				<div className="px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
					{items.map((userItemGroup) => (
						<div key={String(userItemGroup.itemId || userItemGroup.item?.id || userItemGroup.id)} className="flex justify-center">
							<ItemCard
								id={userItemGroup.item?.id || userItemGroup.itemId}
								name={userItemGroup.item?.name}
								number={userItemGroup.item?.number}
								imageUrl={userItemGroup.item?.imageUrl}
								rarity={userItemGroup.item?.rarity}
								nickname={userItemGroup.nickname}
								copiesCount={userItemGroup.copiesCount || 1}
								owned={userItemGroup.status === 'Active'}
								actionLabel={userItemGroup.status === 'InWishlist' ? 'Wishlist' : undefined}
								actionDisabled={userItemGroup.status === 'InWishlist'}
								size="compact"
								onSelect={() => {
									const targetCollectionId = userItemGroup.item?.collection?.id;
									if (targetCollectionId) {
										router.push(`/Collector/MyItems/${targetCollectionId}`);
										return;
									}
								}}
								onInspect={() => selectItem(userItemGroup)}
								onAdd={() => selectItem(userItemGroup)}
							/>
						</div>
					))}
				</div>
			) : (
				<div className="px-4 md:px-6 space-y-3">
					{items.map((userItemGroup) => (
						<ItemList
							key={String(userItemGroup.itemId || userItemGroup.item?.id || userItemGroup.id)}
							id={String(userItemGroup.item?.id || userItemGroup.itemId)}
							name={userItemGroup.item?.name}
							number={userItemGroup.item?.number}
							rarity={userItemGroup.item?.rarity}
							userStatus={
								userItemGroup.status === 'Active'
									? 'OWNED'
									: userItemGroup.status === 'InWishlist'
										? 'WISHLISTED'
										: 'NONE'
							}
							userCopies={userItemGroup.copiesCount || 1}
							onSelect={() => selectItem(userItemGroup)}
							onAdd={() => selectItem(userItemGroup)}
						/>
					))}
				</div>
			)}
		</section>
	);
}
