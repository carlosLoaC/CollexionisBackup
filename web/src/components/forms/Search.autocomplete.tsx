'use client';

import { ClanSearchResult } from '@/components/features/Clan.searchResult';
import { CollectionSearchResult } from '@/components/features/Collection.searchResult';
import { CollectionTagSearchResult } from '@/components/features/CollectionTag.searchResult';
import { ItemSearchResult } from '@/components/features/Item.searchResult';
import { ItemVersionSearchResult } from '@/components/features/ItemVersion.searchResult';
import { OrganizationSearchResult } from '@/components/features/Organization.searchResult';
import { ProfileSearchResult } from '@/components/features/Profile.searchResult';
import { Input } from '@/components/ui/input';
import { SearchResult, inventoryApi, searchApi, wikiApi } from '@collexionis/lib';
import { getUserId } from '@/lib/browser';
import { AlertCircle, Loader2, Search, Sparkles, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

interface SearchAutocompleteProps {
  onClose?: () => void;
  onSelect?: (result: SearchResult) => void;
  showEmptyState?: boolean;
}

const SEARCH_PAGE_SIZE = 25;

export function SearchAutocomplete({
  onClose,
  onSelect,
  showEmptyState = false,
}: SearchAutocompleteProps) {
  const router = useRouter();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState('');
  const [addingIds, setAddingIds] = useState<Set<string>>(new Set());
  const [isFocused, setIsFocused] = useState(false);
  // Sugerencias se manejan vía navegación a la página compartida /suggest

  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const resultsContainerRef = useRef<HTMLDivElement | null>(null);

  const userId = getUserId();

  const highestScore = useMemo(() => {
    if (!results.length) return 0;
    return results.reduce((max, item) => (item.score > max ? item.score : max), 0);
  }, [results]);

  // Ya no se usa portal directo; la UI vive en /suggest

  const performSearch = useCallback(
    async (searchQuery: string, mode: 'reset' | 'more' = 'reset') => {
      const trimmed = searchQuery.trim();
      if (!trimmed || trimmed.length < 2) {
        setResults([]);
        setHasMore(false);
        setLoading(false);
        setLoadingMore(false);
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

      const offset = mode === 'more' ? results.length : 0;

      try {
        const response = await searchApi.globalSearch(
          trimmed,
          SEARCH_PAGE_SIZE,
          mode === 'reset' ? abortControllerRef.current?.signal : undefined,
          undefined,
          offset,
        );

        if (!response || !Array.isArray(response.results)) {
          console.warn('[SearchAutocomplete] Respuesta inválida de búsqueda', response);
          if (mode === 'reset') {
            setResults([]);
            setHasMore(false);
          }
          return;
        }

        setResults((prev) => (mode === 'more' ? [...prev, ...response.results] : response.results));
        setHasMore(Boolean(response.hasMore));
      } catch (err: any) {
        if (err?.name === 'AbortError') {
          // aborted due to new keystroke
        } else if (mode === 'more') {
          console.error('Search load-more error:', err);
          setError('Error cargando más resultados');
        } else {
          console.error('Search error, falling back to Wiki collections:', err);
          try {
            const data: any = await wikiApi.searchCollections(trimmed);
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
              context: 'Colección',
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
              setError('Error en la búsqueda');
            } else {
              setError('');
            }
          } catch (fallbackErr) {
            console.error('Fallback wiki collections search failed:', fallbackErr);
            setError('Error en la búsqueda');
            setResults([]);
            setHasMore(false);
          }
        }
      } finally {
        if (mode === 'more') setLoadingMore(false);
        else setLoading(false);
      }
    },
    [hasMore, loading, loadingMore, results.length],
  );

  // Debounce de búsqueda (400ms como en los autocomplete existentes)
  useEffect(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      void performSearch(query, 'reset');
    }, 400);

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [query, performSearch]);

  const handleResultsScroll = useCallback(() => {
    const container = resultsContainerRef.current;
    if (!container || !hasMore || loading || loadingMore) return;

    const remaining = container.scrollHeight - container.scrollTop - container.clientHeight;
    if (remaining < 120) {
      void performSearch(query, 'more');
    }
  }, [hasMore, loading, loadingMore, performSearch, query]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setIsFocused(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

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
    const closeOnSelect = (selected: SearchResult) => {
      onSelect?.(selected);
      onClose?.();
      setIsFocused(false);
    };

    switch (result.type) {
      case 'collection':
        return (
          <CollectionSearchResult
            key={key}
            result={result}
            onAdd={userId ? handleAddCollection : undefined}
            onSelect={() => closeOnSelect(result)}
            isLoading={isAdding}
          />
        );
      case 'item':
        return (
          <ItemSearchResult
            key={key}
            result={result}
            onAdd={userId ? handleAddItem : undefined}
            onSelect={() => closeOnSelect(result)}
            isLoading={isAdding}
          />
        );
      case 'itemVersion':
        return (
          <ItemVersionSearchResult
            key={key}
            result={result}
            onAdd={userId ? () => handleAddItemVersion(result) : undefined}
            onSelect={() => closeOnSelect(result)}
            isLoading={isAdding}
          />
        );
      case 'organization': {
        return (
          <OrganizationSearchResult
            key={key}
            result={result}
            onSelect={closeOnSelect}
          />
        );
      }
      case 'collectionTag': {
        return (
          <CollectionTagSearchResult
            key={key}
            result={result}
            onSelect={closeOnSelect}
          />
        );
      }
      case 'profile': {
        return (
          <ProfileSearchResult
            key={key}
            result={result}
            onSelect={closeOnSelect}
          />
        );
      }
      case 'clan': {
        return (
          <ClanSearchResult
            key={key}
            result={result}
            onSelect={closeOnSelect}
          />
        );
      }
      default:
        return null;
    }
  };

  const showPanel = isFocused && (loading || !!error || query.trim().length > 0 || showEmptyState);

  return (
    <div className="w-full relative" ref={dropdownRef}>
      {/* Search Input */}
      <div className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground flex-shrink-0" />
        <Input
          autoFocus
          placeholder="Buscar colecciones, items, versiones..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          onFocus={() => setIsFocused(true)}
          className="w-full pl-10 pr-10 py-2 text-sm bg-background/30 border border-border/30 text-foreground placeholder:text-muted-foreground focus-visible:ring-accent/20 focus-visible:border-border/40 rounded-lg transition-all"
        />
        {query && (
          <button
            onClick={() => setQuery('')}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground flex-shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Results Overlay */}
      {showPanel && (
        <div className="absolute left-0 right-0 top-full mt-2 z-50 rounded-lg border border-border/30 bg-card/60 shadow-md backdrop-blur-md">
          <div className="p-3 space-y-3">
            {/* Error */}
            {error && (
              <div className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 p-2 text-sm text-destructive">
                <AlertCircle className="w-4 h-4" />
                {error}
              </div>
            )}

            {/* Loading */}
            {loading && (
              <div className="flex items-center justify-center py-6">
                <Loader2 className="w-5 h-5 animate-spin text-muted-foreground" />
              </div>
            )}

            {/* Results */}
            {!loading && results.length > 0 && (
              <div
                ref={resultsContainerRef}
                onScroll={handleResultsScroll}
                className="space-y-2 max-h-[360px] overflow-y-auto"
              >
                {results.map((result) => renderResult(result))}
                {loadingMore && (
                  <div className="flex items-center justify-center py-3">
                    <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
                  </div>
                )}
              </div>
            )}

            {/* No Results */}
            {!loading && query.trim().length >= 2 && results.length === 0 && (
              <div className="text-center py-6 text-sm text-muted-foreground">
                No se encontraron resultados para "{query}"
              </div>
            )}

            {/* Empty State */}
            {showEmptyState && !loading && query.trim().length === 0 && (
              <div className="text-center py-6 text-sm text-muted-foreground space-y-2">
                <p>Escribe para buscar</p>
                <p className="text-xs">Colecciones, items, versiones y más</p>
              </div>
            )}

            {/* Suggest buttons should appear only when there are no matches */}
            {!loading && query.trim().length >= 2 && results.length === 0 && (
              <div className="border-t border-border/40 pt-3 space-y-2">
                {/* Sugerencias como líneas de resultado */}
                <button
                  type="button"
                  className="group w-full flex items-center gap-3 rounded-lg border border-border/40 bg-background/10 p-3 transition-colors hover:bg-background/20"
                  onClick={() => {
                    const prev = typeof window !== 'undefined' ? `${location.pathname}${location.search}` : '';
                    setIsFocused(false);
                    onClose?.();
                    router.push(`/Collector/Suggest?type=collection&q=${encodeURIComponent(query)}${prev ? `&prev=${encodeURIComponent(prev)}` : ''}`);
                  }}
                >
                  <div className="h-10 w-10 flex-shrink-0 rounded-md bg-card/40 flex items-center justify-center">
                    <Sparkles className="h-5 w-5 text-accent" />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="font-semibold text-sm text-foreground line-clamp-1">Sugerir colección "{query}"</div>
                    <div className="text-xs text-muted-foreground">Crear una nueva colección en Wiki</div>
                  </div>
                </button>

                <button
                  type="button"
                  className="group w-full flex items-center gap-3 rounded-lg border border-border/40 bg-background/10 p-3 transition-colors hover:bg-background/20"
                  onClick={() => {
                    const prev = typeof window !== 'undefined' ? `${location.pathname}${location.search}` : '';
                    setIsFocused(false);
                    onClose?.();
                    router.push(`/Collector/Suggest?type=item&q=${encodeURIComponent(query)}${prev ? `&prev=${encodeURIComponent(prev)}` : ''}`);
                  }}
                >
                  <div className="h-10 w-10 flex-shrink-0 rounded-md bg-card/40 flex items-center justify-center">
                    <Sparkles className="h-5 w-5 text-accent" />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="font-semibold text-sm text-foreground line-clamp-1">Sugerir item "{query}"</div>
                    <div className="text-xs text-muted-foreground">Crear un nuevo item en Wiki</div>
                  </div>
                </button>

                <button
                  type="button"
                  className="group w-full flex items-center gap-3 rounded-lg border border-border/40 bg-background/10 p-3 transition-colors hover:bg-background/20"
                  onClick={() => {
                    const prev = typeof window !== 'undefined' ? `${location.pathname}${location.search}` : '';
                    setIsFocused(false);
                    onClose?.();
                    router.push(`/Collector/Suggest?type=itemVersion&q=${encodeURIComponent(query)}${prev ? `&prev=${encodeURIComponent(prev)}` : ''}`);
                  }}
                >
                  <div className="h-10 w-10 flex-shrink-0 rounded-md bg-card/40 flex items-center justify-center">
                    <Sparkles className="h-5 w-5 text-accent" />
                  </div>
                  <div className="flex-1 min-w-0 text-left">
                    <div className="font-semibold text-sm text-foreground line-clamp-1">Sugerir versión "{query}"</div>
                    <div className="text-xs text-muted-foreground">Crear una nueva versión de item en Wiki</div>
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* handled by shared /suggest page */}

    </div>
  );
}
