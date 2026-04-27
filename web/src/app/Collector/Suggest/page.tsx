"use client";

import { CollectionSuggestForm } from '@/components/forms/CollectionSuggest.form';
import { CollectionTagSuggestForm } from '@/components/forms/CollectionTagSuggest.form';
import { CollectionTypeSuggestForm } from '@/components/forms/CollectionTypeSuggest.form';
import { ItemSuggestForm } from '@/components/forms/ItemSuggest.form';
import { ItemVersionSuggestForm } from '@/components/forms/ItemVersionSuggest.form';
import { PublisherSuggestForm } from '@/components/forms/PublisherSuggest.form';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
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
      await inventoryApi.addCollectionToInventory({ userId: actorId, collectionId: createdCollection.id });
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
      await inventoryApi.addItemToInventory({ userId: actorId, itemId: createdItem.id });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('inventory:items-changed', { detail: { itemId: createdItem.id } }));
      }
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
      await inventoryApi.addItemToInventory({ userId: actorId, itemId });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(
          new CustomEvent('inventory:items-changed', { detail: { itemVersionId: createdItemVersion?.id } })
        );
      }
    },
    [actorId]
  );

  const title =
    type === 'collection'
      ? 'Sugerir colección'
      : type === 'item'
        ? 'Sugerir ítem'
        : type === 'itemVersion'
          ? 'Sugerir versión de ítem'
          : type === 'publisher'
            ? 'Sugerir publisher'
            : type === 'collectionType'
              ? 'Sugerir tipo de colección'
              : 'Sugerir etiqueta de colección';

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title={title}
        subtitle="Ayuda a mejorar la base de datos pública."
        onBack={close}
        backLabel="Volver"
        showChecklist={false}
      />

      <div className="px-4 md:px-6">
        <div className="mx-auto w-full max-w-3xl">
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
          {type === 'publisher' && <PublisherSuggestForm onSuccess={async () => close()} onCancel={close} />}
          {type === 'collectionType' && <CollectionTypeSuggestForm onSuccess={async () => close()} onCancel={close} />}
          {type === 'collectionTag' && <CollectionTagSuggestForm onSuccess={async () => close()} onCancel={close} />}
        </div>
      </div>
    </section>
  );
}

export default function SuggestPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      }
    >
      <SuggestClient />
    </Suspense>
  );
}
