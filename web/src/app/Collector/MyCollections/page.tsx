'use client';

import { CollectionCard } from '@/components/features/Collection.card';
import { CollectionList } from '@/components/features/Collection.list';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { useInspector } from '@/contexts/InspectorContext';
import { useActorId } from '@/hooks/useActorId';
import { handleAuthError } from '@/utils/handle-auth-error';
import { inventoryApi } from '@collexionis/lib';
import { useQuery } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';

type ViewMode = 'card' | 'list';

const normalizeCollectionCopy = (copy: any) => ({
	id: String(copy?.id || ''),
	collectionId: copy?.collectionId || copy?.collection?.id,
	nickname: copy?.nickname,
	condition: copy?.condition,
	status: copy?.status,
	ownedItemsCount: copy?.ownedItemsCount,
	completionPercentage: copy?.completionPercentage,
	totalItemsCount: copy?.totalItemsCount,
	collectionTagName: copy?.collectionTagName,
	collection: copy?.collection,
});

export default function MyCollectionsPage() {
	const router = useRouter();
	const { setInspectorData } = useInspector();

	const [viewMode, setViewMode] = useState<ViewMode>('card');

	const { actorId, authUserId, isLoading: actorLoading } = useActorId();
	const ownerId = actorId || authUserId;

	const {
		data: collections,
		isLoading: loading,
		error,
		refetch,
	} = useQuery({
		queryKey: ['my-collections', ownerId],
		queryFn: async () => {
			if (!ownerId) return [];

			// Obtener colecciones con datos precalculados del backend
			const collections = (await inventoryApi.getMyCollections(ownerId, 1, 500)).map(normalizeCollectionCopy);

			if (!Array.isArray(collections) || collections.length === 0) {
				return [];
			}

			const resolveCollectionId = (entry: any): string | null => {
				const directId = entry?.collection?.id;
				const relationId = entry?.collectionId;
				const id = directId || relationId;
				return id ? String(id) : null;
			};

			// Agrupar por collectionId para contar copias del usuario
			const collectionsByIdMap = new Map<string, any>();
			collections.forEach((col: any) => {
				const colId = resolveCollectionId(col);
				if (!colId) return;

				if (!collectionsByIdMap.has(colId)) {
					collectionsByIdMap.set(colId, {
						...col,
						collection: col?.collection,
						copiesCount: 0,
						allCopies: [],
					});
				}

				const entry = collectionsByIdMap.get(colId)!;
				entry.copiesCount += 1;
				entry.allCopies.push(col);
			});

			return Array.from(collectionsByIdMap.values());
		},
	});

	// Handle query errors (log but don't show to user)
	useEffect(() => {
		if (error) {
			console.error('Error loading collections:', error);
			if (handleAuthError(error)) return;
		}
	}, [error]);

	// Refetch cuando cambian las colecciones
	useEffect(() => {
		const handleCollectionsChanged = () => {
			refetch();
		};
		if (typeof window !== 'undefined') {
			window.addEventListener('inventory:collections-changed', handleCollectionsChanged);
			return () => window.removeEventListener('inventory:collections-changed', handleCollectionsChanged);
		}
		return undefined;
	}, [refetch]);

	const hasCollections = Array.isArray(collections) && collections.length > 0;

	// ✅ Mostrar loader dentro del panel (con header visible) mientras se cargan datos
	// No bloqueamos con fullscreen, cargamos el layout directamente
	if (loading || (actorLoading && collections === undefined)) {
		return (
			<section className="space-y-6 pb-10">
				<ExplorerHeader
					title="Mis Colecciones"
					showChecklist={false}
				/>
				<div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-12 flex items-center justify-center min-h-[400px]">
					<BrandedLoader size="md" />
				</div>
			</section>
		);
	}


	// _____________________________________________________________________________
	// FUNCTIONS
	// _____________________________________________________________________________

	function selectCollection(userCollection: any) {
		const allCopies = userCollection.allCopies || [userCollection];
		const totalItemsCount = userCollection.collection?.totalItems || 0;
		// Usar ownedItemsCount precalculado del backend
		const ownedItemsCount = userCollection.ownedItemsCount || 0;
		const completionPercentage = userCollection.completionPercentage ?? 0;

		setInspectorData({
			kind: 'my-collection',
			userCollectionId: userCollection.id,
			name: userCollection.collection?.name,
			nickname: userCollection.nickname,
			imageUrl: userCollection.collection?.imageUrl,
			collection: {
				id: userCollection.collection?.id || userCollection.collectionId,
				name: userCollection.collection?.name,
				year: userCollection.collection?.year,
				manufacturer: userCollection.collection?.publisher?.name,
				itemsCount: totalItemsCount,
			},
			stats: {
				ownedItemsCount: ownedItemsCount,
				totalItemsCount: totalItemsCount,
				completionPercentage: completionPercentage,
				totalCopies: allCopies.length,
			},
			userItems: allCopies.map((copy: any, idx: number) => ({
				id: copy.id,
				name: copy.collection?.name,
				nickname: copy.nickname || `copia ${idx + 1}`,
				condition: copy.condition,
				status: copy.status,
				completionPercentage: completionPercentage,
				ownedItemsCount: ownedItemsCount,
				totalCount: totalItemsCount,
			})),
			activeCopyIndex: 0,
		});
	}

	// _____________________________________________________________________________
	// RENDER
	// _____________________________________________________________________________

	return (
		<section className="space-y-6 pb-10">
			{/* HEADER */}
			<ExplorerHeader
				title="Mis Colecciones"
				viewMode={viewMode}
				onViewModeChange={(mode) => setViewMode(mode as ViewMode)}
				showChecklist={false}
				viewModeOrder={['list', 'card']}
				viewModeSelectedStyle="circle"
			/>

			{/* CONTENT */}
			{!hasCollections ? (
				<div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/10 p-8 text-sm text-muted-foreground">
					No tienes colecciones activas aún.
				</div>
			) : viewMode === 'card' ? (
				<div className="px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
					{(collections || []).map((userCollection, idx) => (
						<div
							key={`${userCollection.id}-${userCollection.collection?.id || userCollection.collectionId}-${idx}`}
							className="flex justify-center"
						>
							<CollectionCard
								id={userCollection.collection?.id || userCollection.collectionId}
								name={userCollection.collection?.name}
								tagName={
									userCollection.collection?.collectionTag?.name ||
									userCollection.collection?.tagName ||
									userCollection.collection?.collectionTagName ||
									userCollection.collectionTagName
								}
								imageUrl={userCollection.collection?.imageUrl}
								manufacturer={userCollection.collection?.publisher?.name}
								itemsCount={userCollection.totalItemsCount ?? userCollection.collection?.totalItems}
								ownedItemsCount={userCollection.ownedItemsCount || 0}
								completionPercentage={userCollection.completionPercentage ?? 0}
								copiesCount={userCollection.copiesCount || 1}
								year={userCollection.collection?.year}
								size="compact"
								onSelect={() =>
									router.push(
										`/Collector/MyItems/${userCollection.collection?.id || userCollection.collectionId}`
									)
								}
								onInspect={() => selectCollection(userCollection)}
								onViewItems={() =>
									router.push(
										`/Collector/MyItems/${userCollection.collection?.id || userCollection.collectionId}`
									)
								}
							/>
						</div>
					))}
				</div>
			) : (
				<div className="px-4 md:px-6 space-y-2">
					{(collections || []).map((userCollection, idx) => (
						<CollectionList
							key={`${userCollection.id}-${userCollection.collection?.id || userCollection.collectionId}-${idx}`}
							id={userCollection.collection?.id || userCollection.collectionId}
							name={userCollection.collection?.name}
							tagName={
								userCollection.collection?.collectionTag?.name ||
								userCollection.collection?.CollectionTag?.name ||
								userCollection.collection?.tagName ||
								userCollection.collection?.collectionTagName ||
								userCollection.collectionTagName
							}
							imageUrl={userCollection.collection?.imageUrl}
							manufacturer={userCollection.collection?.publisher?.name}
							year={userCollection.collection?.year}
							copiesCount={userCollection.copiesCount || 1}
							ownedItemsCount={userCollection.ownedItemsCount || 0}
							totalItemsCount={userCollection.totalItemsCount ?? userCollection.collection?.totalItems}
							completionPercentage={userCollection.completionPercentage}
							onSelect={() =>
								router.push(
									`/Collector/MyItems/${userCollection.collection?.id || userCollection.collectionId}`
								)
							}
						/>
					))}
				</div>
			)}
		</section>
	);
}
