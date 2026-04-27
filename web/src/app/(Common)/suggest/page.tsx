"use client";

import { CollectionSuggestForm } from '@/components/forms/CollectionSuggest.form';
import { CollectionTagSuggestForm } from '@/components/forms/CollectionTagSuggest.form';
import { CollectionTypeSuggestForm } from '@/components/forms/CollectionTypeSuggest.form';
import { ItemSuggestForm } from '@/components/forms/ItemSuggest.form';
import { ItemVersionSuggestForm } from '@/components/forms/ItemVersionSuggest.form';
import { PublisherSuggestForm } from '@/components/forms/PublisherSuggest.form';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { useActorId } from '@/hooks/useActorId';
import { inventoryApi } from '@collexionis/lib';
import { useRouter, useSearchParams } from 'next/navigation';
import { Suspense, useCallback, useEffect } from 'react';

type SuggestType =
	| 'collection'
	| 'item'
	| 'itemVersion'
	| 'publisher'
	| 'collectionType'
	| 'collectionTag';

function SuggestClient() {
	const router = useRouter();
	const params = useSearchParams();

	const type = (params.get('type') || 'collection') as SuggestType;
	const query = params.get('q') || '';
	const prev = params.get('prev') || '';
	const { actorId } = useActorId();

	const close = useCallback(() => {
		if (prev) {
			router.push(prev);
		} else {
			router.back();
		}
	}, [prev, router]);

	useEffect(() => {
		const onKey = (e: KeyboardEvent) => {
			if (e.key === 'Escape') close();
		};
		window.addEventListener('keydown', onKey);
		return () => window.removeEventListener('keydown', onKey);
	}, [close]);

	const addCollectionToInventory = useCallback(
		async (createdCollection: any) => {
			if (!actorId) throw new Error('No se detectó usuario autenticado.');
			await inventoryApi.addCollectionToInventory({ collectionId: createdCollection.id });
			if (typeof window !== 'undefined') {
				window.dispatchEvent(
					new CustomEvent('inventory:collections-changed', { detail: { collectionId: createdCollection.id } })
				);
			}
		},
		[actorId]
	);

	const addItemToInventory = useCallback(
		async (createdItem: any) => {
			if (!actorId) throw new Error('No se detectó usuario autenticado.');
			await inventoryApi.addItemToInventory({ itemId: createdItem.id });
		},
		[actorId]
	);

	const addItemVersionToInventory = useCallback(
		async (createdItemVersion: any) => {
			if (!actorId) throw new Error('No se detectó usuario autenticado.');
			const itemId = String(createdItemVersion?.itemId || '').trim();
			if (!itemId) {
				throw new Error('No se pudo resolver el item base de la versión creada.');
			}
			await inventoryApi.addItemToInventory({ itemId });
		},
		[actorId]
	);

	return (
		<div className="fixed inset-0 z-50">
			{/* Backdrop */}
			<div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={close} />

			{/* Centered modal */}
			<div className="absolute inset-0 flex items-center justify-center p-6">
				<div className="w-full max-w-3xl rounded-xl border border-slate-700 bg-slate-900/80 shadow-2xl animate-in fade-in zoom-in duration-200">
					<div className="p-6">
						{type === 'collection' && (
							<CollectionSuggestForm
								query={query}
								resultsCount={0}
								highestScore={0}
								onCreateNew={async () => close()}
								onAddToInventory={addCollectionToInventory}
								onCancel={close}
							/>
						)}
						{type === 'item' && (
							<ItemSuggestForm
								query={query}
								onCreateNew={async () => close()}
								onAddToInventory={addItemToInventory}
								onCancel={close}
							/>
						)}
						{type === 'itemVersion' && (
							<ItemVersionSuggestForm
								query={query}
								onCreateNew={async () => close()}
								onAddToInventory={addItemVersionToInventory}
								onCancel={close}
							/>
						)}
						{type === 'publisher' && (
							<PublisherSuggestForm onSuccess={async () => close()} onCancel={close} />
						)}
						{type === 'collectionType' && (
							<CollectionTypeSuggestForm onSuccess={async () => close()} onCancel={close} />
						)}
						{type === 'collectionTag' && (
							<CollectionTagSuggestForm onSuccess={async () => close()} onCancel={close} />
						)}
					</div>
				</div>
			</div>
		</div>
	);
}

export default function SuggestPage() {
	return (
		<Suspense
			fallback={
				<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
					<BrandedLoader size="sm" />
				</div>
			}
		>
			<SuggestClient />
		</Suspense>
	);
}

