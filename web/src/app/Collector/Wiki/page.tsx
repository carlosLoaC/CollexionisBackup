"use client";

import { CollectionCard } from '@/components/features/Collection.card';
import { ExplorerHeader } from '@/components/shell/Explorer.header';
import { BrandedLoader } from '@/components/ui/BrandedLoader';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useInspector } from '@/contexts/InspectorContext';
import { wikiApi } from '@collexionis/lib';
import { Search } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useState } from 'react';

export default function WikiPage() {
  const router = useRouter();
  const { setInspectorData } = useInspector();

  const [inputQuery, setInputQuery] = useState('');
  const [query, setQuery] = useState('');
  const [loadedQuery, setLoadedQuery] = useState<string | null>(null);
  const [isInitialLoading, setIsInitialLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [collections, setCollections] = useState<any[]>([]);

  const busy = isInitialLoading || isRefreshing;

  const load = useCallback(async (mode: 'initial' | 'refresh', nextQuery: string) => {
    try {
      if (mode === 'initial') setIsInitialLoading(true);
      else setIsRefreshing(true);
      setError(null);
      const trimmed = nextQuery.trim();
      const payload = trimmed
        ? await wikiApi.searchCollections(trimmed)
        : await wikiApi.getCollections({ page: 1, limit: 60 });
      const list = Array.isArray(payload) ? payload : payload?.items || payload?.results || [];
      setCollections(Array.isArray(list) ? list : []);
      setLoadedQuery(trimmed);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error cargando wiki');
      if (mode === 'initial') setCollections([]);
    } finally {
      if (mode === 'initial') setIsInitialLoading(false);
      setIsRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load('initial', '');
  }, [load]);

  useEffect(() => {
    const trimmed = query.trim();
    if (loadedQuery === null) return;
    if (trimmed === loadedQuery) return;
    void load('refresh', trimmed);
  }, [load, loadedQuery, query]);

  const openCollection = useCallback(
    (col: any) => {
      const id = String(col?.id || col?.Id || col?.CollectionId || '');
      if (!id) return;
      setInspectorData({
        kind: 'collection-template',
        id,
        name: col?.name,
        description: col?.description,
        imageUrl: col?.imageUrl,
        collection: {
          id,
          name: col?.name,
          year: col?.year,
          manufacturer: col?.publisher?.name,
          itemsCount: col?.totalItems ?? col?.itemsCount,
        },
      });
    },
    [setInspectorData]
  );

  const goToItems = useCallback(
    (col: any) => {
      const id = String(col?.id || col?.Id || col?.CollectionId || '');
      if (!id) return;
      router.push(`/Collector/MyItems/${id}`);
    },
    [router]
  );

  const subtitle = useMemo(() => (query.trim() ? `Búsqueda: “${query.trim()}”` : 'Base de datos pública de colecciones.'), [query]);

  const commitSearch = useCallback(() => {
    setQuery(inputQuery.trim());
  }, [inputQuery]);

  return (
    <section className="space-y-6 pb-10">
      <ExplorerHeader
        title="Wiki"
        subtitle={subtitle}
        showChecklist={false}
      />

      <div className="px-4 md:px-6">
        <div className="flex items-center gap-2 rounded-xl border border-border/25 bg-background/10 p-3">
          <Search className="h-4 w-4 text-muted-foreground" />
          <Input
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') commitSearch();
            }}
            placeholder="Buscar colecciones…"
            className="h-9 bg-transparent border-transparent focus-visible:ring-0 focus-visible:ring-offset-0"
          />
          <Button variant="outline" size="sm" onClick={commitSearch} disabled={busy}>
            Buscar
          </Button>
        </div>
      </div>

      {error && (
        <div className="mx-4 md:mx-6 rounded-lg border border-destructive/40 bg-destructive/10 px-4 py-3 text-sm text-destructive">
          {error}
        </div>
      )}

      {isInitialLoading ? (
        <div className="mx-4 md:px-6 rounded-lg border border-border/25 bg-background/5 p-8 flex items-center justify-center min-h-[300px]">
          <BrandedLoader size="sm" />
        </div>
      ) : collections.length === 0 ? (
        <div className="mx-4 md:mx-6 rounded-xl border border-border/25 bg-background/10 p-8 text-center">
          <div className="text-4xl">📚</div>
          <div className="mt-3 text-sm font-semibold text-foreground">Sin resultados</div>
          <div className="mt-1 text-sm text-muted-foreground">Prueba otra búsqueda.</div>
        </div>
      ) : (
        <div className="px-4 md:px-6 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
          {collections.map((col, idx) => {
            const id = String(col?.id || col?.Id || col?.CollectionId || '');
            const key = id || `${String(col?.name || 'collection')}-${String(col?.year || '')}-${idx}`;
            return (
              <div key={key} className="flex justify-center">
                <CollectionCard
                  id={id}
                  name={col?.name || 'Colección'}
                  tagName={
                    col?.collectionTag?.name ||
                    col?.CollectionTag?.name ||
                    col?.tagName ||
                    col?.collectionTagName
                  }
                  imageUrl={col?.imageUrl}
                  manufacturer={col?.publisher?.name}
                  year={col?.year}
                  copiesCount={1}
                  ownedItemsCount={0}
                  itemsCount={col?.totalItems ?? col?.itemsCount ?? 0}
                  completionPercentage={0}
                  size="compact"
                  onSelect={() => openCollection(col)}
                  onViewItems={() => goToItems(col)}
                />
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
