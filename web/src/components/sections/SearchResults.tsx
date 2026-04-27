'use client';

import { ClanSearchResult } from '@/components/features/Clan.searchResult';
import { CollectionSearchResult } from '@/components/features/Collection.searchResult';
import { CollectionTagSearchResult } from '@/components/features/CollectionTag.searchResult';
import { ItemSearchResult } from '@/components/features/Item.searchResult';
import { ItemVersionSearchResult } from '@/components/features/ItemVersion.searchResult';
import { OrganizationSearchResult } from '@/components/features/Organization.searchResult';
import { ProfileSearchResult } from '@/components/features/Profile.searchResult';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { SearchResult, inventoryApi, searchApi } from '@collexionis/lib';
import { Loader2, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';

interface SearchResultsProps {
  initialQuery?: string;
  userId?: string;
  onResultSelect?: (result: SearchResult) => void;
}

const SEARCH_PAGE_SIZE = 30;

export function SearchResults({ initialQuery = '', userId, onResultSelect }: SearchResultsProps) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const abortControllerRef = useRef<AbortController | null>(null);
  const searchTimeoutRef = useRef<NodeJS.Timeout | null>(null);
  const loadMoreTriggerRef = useRef<HTMLDivElement | null>(null);
  const [addingIds, setAddingIds] = useState<Set<string>>(new Set());

  const loadSearchPage = useCallback(
    async (mode: 'reset' | 'more') => {
      const trimmedQuery = query.trim();
      if (!trimmedQuery) {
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
        const offset = mode === 'more' ? results.length : 0;
        const response = await searchApi.globalSearch(
          trimmedQuery,
          SEARCH_PAGE_SIZE,
          mode === 'reset' ? abortControllerRef.current?.signal : undefined,
          undefined,
          offset,
        );

        const nextResults = Array.isArray(response.results) ? response.results : [];
        setResults((prev) => (mode === 'more' ? [...prev, ...nextResults] : nextResults));
        setHasMore(Boolean(response.hasMore));
      } catch (err) {
        if ((err as any)?.name !== 'AbortError') {
          console.error('Search error:', err);
          setError(mode === 'more' ? 'Error cargando más resultados' : 'Error en la búsqueda');
        }
      } finally {
        if (mode === 'more') setLoadingMore(false);
        else setLoading(false);
      }
    },
    [query, results.length, hasMore, loading, loadingMore],
  );

  // Debounced search
  useEffect(() => {
    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    if (!query.trim()) {
      setResults([]);
      setHasMore(false);
      setError('');
      return;
    }

    searchTimeoutRef.current = setTimeout(async () => {
      await loadSearchPage('reset');
    }, 300);

    return () => {
      if (searchTimeoutRef.current) {
        clearTimeout(searchTimeoutRef.current);
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, [query, loadSearchPage]);

  const handleLoadMore = useCallback(() => {
    void loadSearchPage('more');
  }, [loadSearchPage]);

  useEffect(() => {
    const trigger = loadMoreTriggerRef.current;
    if (!trigger || !hasMore || loading || loadingMore || !query.trim() || !!error) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          void loadSearchPage('more');
        }
      },
      {
        root: null,
        rootMargin: '300px 0px',
        threshold: 0,
      },
    );

    observer.observe(trigger);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, query, error, loadSearchPage]);

  const handleAddCollection = useCallback(
    async (collectionId: string) => {
      if (!userId) return;
      try {
        setAddingIds((prev) => new Set([...prev, collectionId]));
        await inventoryApi.addCollectionToInventory({ userId, collectionId });
        if (typeof window !== 'undefined') {
          window.dispatchEvent(
            new CustomEvent('inventory:collections-changed', { detail: { collectionId } })
          );
        }
      } catch (err) {
        console.error('Error adding collection:', err);
      } finally {
        setAddingIds((prev) => {
          const next = new Set(prev);
          next.delete(collectionId);
          return next;
        });
      }
    },
    [userId]
  );

  const handleAddItem = useCallback(
    async (itemId: string) => {
      if (!userId) return;
      try {
        setAddingIds((prev) => new Set([...prev, itemId]));
        await inventoryApi.addItemToInventory({ userId, itemId });
      } catch (err) {
        console.error('Error adding item:', err);
      } finally {
        setAddingIds((prev) => {
          const next = new Set(prev);
          next.delete(itemId);
          return next;
        });
      }
    },
    [userId]
  );

  const handleAddItemVersion = useCallback(
    async (result: SearchResult) => {
      if (!userId) return;
      const itemVersionId = result.id;
      const itemVersionData = result.data as { itemId?: string } | undefined;
      const itemId = String(itemVersionData?.itemId || '').trim();
      if (!itemId) {
        console.error('Error adding item version: missing base itemId in search result');
        return;
      }
      try {
        setAddingIds((prev) => new Set([...prev, itemVersionId]));
        await inventoryApi.addItemToInventory({ userId, itemId });
      } catch (err) {
        console.error('Error adding item version:', err);
      } finally {
        setAddingIds((prev) => {
          const next = new Set(prev);
          next.delete(itemVersionId);
          return next;
        });
      }
    },
    [userId]
  );

  const renderResult = (result: SearchResult) => {
    const key = `${result.type}-${result.id}`;
    const isAdding = addingIds.has(result.id);

    switch (result.type) {
      case 'collection':
        return (
          <CollectionSearchResult
            key={key}
            result={result}
            onAdd={userId ? handleAddCollection : undefined}
            onSelect={() => onResultSelect?.(result)}
            isLoading={isAdding}
          />
        );
      case 'item':
        return (
          <ItemSearchResult
            key={key}
            result={result}
            onAdd={userId ? handleAddItem : undefined}
            onSelect={() => onResultSelect?.(result)}
            isLoading={isAdding}
          />
        );
      case 'itemVersion':
        return (
          <ItemVersionSearchResult
            key={key}
            result={result}
            onAdd={userId ? () => handleAddItemVersion(result) : undefined}
            onSelect={() => onResultSelect?.(result)}
            isLoading={isAdding}
          />
        );
      case 'organization': {
        return <OrganizationSearchResult key={key} result={result} onSelect={onResultSelect} />;
      }
      case 'collectionTag': {
        return <CollectionTagSearchResult key={key} result={result} onSelect={onResultSelect} />;
      }
      case 'profile': {
        return <ProfileSearchResult key={key} result={result} onSelect={onResultSelect} />;
      }
      case 'clan': {
        return <ClanSearchResult key={key} result={result} onSelect={onResultSelect} />;
      }
      default:
        return null;
    }
  };

  return (
    <div className="w-full space-y-4 p-4">
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input
          placeholder="Buscar colecciones, items, perfiles, clanes..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="pl-10 pr-10"
          autoFocus
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-3 top-3 text-muted-foreground hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Results */}
      <div className="space-y-3">
        {loading && (
          <div className="flex items-center justify-center gap-2 py-8">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm text-muted-foreground">Buscando...</span>
          </div>
        )}

        {error && (
          <div className="rounded-lg bg-destructive/10 p-3 text-sm text-destructive">
            {error}
          </div>
        )}

        {!loading && query && results.length === 0 && (
          <div className="rounded-lg border border-dashed p-8 text-center text-muted-foreground">
            No se encontraron resultados para "{query}"
          </div>
        )}

        {results.map((result) => renderResult(result))}

        {!loading && hasMore && !error && (
          <div ref={loadMoreTriggerRef} className="flex justify-center pt-2">
            <Button variant="outline" onClick={handleLoadMore} disabled={loadingMore}>
              {loadingMore ? 'Cargando...' : 'Cargar más'}
            </Button>
          </div>
        )}
      </div>

      {/* Suggest Section */}
      {!loading && query && results.length > 0 && (
        <div className="border-t pt-4 space-y-3">
          <p className="text-sm font-semibold text-muted-foreground">¿No encontraste lo que buscabas?</p>
          <div className="grid grid-cols-3 gap-2">
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => {
                const prev = typeof window !== 'undefined' ? `${location.pathname}${location.search}` : '';
                const q = encodeURIComponent(query);
                const suffix = prev ? `&prev=${encodeURIComponent(prev)}` : '';
                window.location.href = `/Collector/Suggest?type=collection&q=${q}${suffix}`;
              }}
            >
              Sugerir colección
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => {
                const prev = typeof window !== 'undefined' ? `${location.pathname}${location.search}` : '';
                const q = encodeURIComponent(query);
                const suffix = prev ? `&prev=${encodeURIComponent(prev)}` : '';
                window.location.href = `/Collector/Suggest?type=item&q=${q}${suffix}`;
              }}
            >
              Sugerir item
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="text-xs"
              onClick={() => {
                const prev = typeof window !== 'undefined' ? `${location.pathname}${location.search}` : '';
                const q = encodeURIComponent(query);
                const suffix = prev ? `&prev=${encodeURIComponent(prev)}` : '';
                window.location.href = `/Collector/Suggest?type=itemVersion&q=${q}${suffix}`;
              }}
            >
              Sugerir versión
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
