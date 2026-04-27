'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { wikiApi } from '@collexionis/lib';
import { AlertCircle, AlertTriangle, Info, Loader2, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CollectionSuggestForm } from './CollectionSuggest.form';

interface Collection {
  id: string;
  name: string;
  description?: string;
  itemsCount?: number;
  totalItems?: number;
  manufacturer?: string;
  publisher_id?: string;
  collection_type_id?: string;
  year?: number;
  release_year?: number;
  imageUrl?: string;
  similarity_score?: number;
  status?: string;
  curation_stage?: string;
}

interface WikiSearchResponse {
  allowCreate: boolean;
  similarCollections: Collection[];
  queryText: string;
  highestScore?: number;
}

interface CollectionSearchFormProps {
  onSelectCollection?: (collection: Collection) => void;
  onCreateNew?: (data: any) => void;
  onAddToInventory?: (collection: Collection) => void;
}

export function CollectionSearchForm({
  onSelectCollection,
  onCreateNew,
  onAddToInventory,
}: CollectionSearchFormProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Collection[]>([]);
  const [allowCreate, setAllowCreate] = useState(true);
  const [highestScore, setHighestScore] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [showSuggestForm, setShowSuggestForm] = useState(false);

  // Refs para debounce y cancelación de requests
  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  // Búsqueda con debounce de 600ms
  useEffect(() => {
    // Limpiar timer anterior
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    // Cancelar request anterior si existe
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    if (!query.trim()) {
      setResults([]);
      setShowSuggestForm(false);
      setLoading(false);
      return;
    }

    // Iniciar timer para debounce
    debounceTimer.current = setTimeout(async () => {
      try {
        setLoading(true);
        setError('');

        // Crear nuevo AbortController para este request
        abortControllerRef.current = new AbortController();

        // Usar wikiApi directamente desde lib
        const data = await wikiApi.searchCollections(query);
        setResults(
          (Array.isArray(data.similarCollections) ? data.similarCollections : []).map((entry) => ({
            id: String(entry.id || ''),
            name: String(entry.name || entry.title || entry.id || ''),
            description: typeof entry.description === 'string' ? entry.description : undefined,
            itemsCount: typeof entry.itemsCount === 'number' ? entry.itemsCount : undefined,
            totalItems: typeof entry.totalItems === 'number' ? entry.totalItems : undefined,
            manufacturer: typeof entry.manufacturer === 'string'
              ? entry.manufacturer
              : typeof entry.publisherName === 'string'
              ? entry.publisherName
              : undefined,
            publisher_id: typeof entry.publisher_id === 'string' ? entry.publisher_id : undefined,
            collection_type_id: typeof entry.collection_type_id === 'string' ? entry.collection_type_id : undefined,
            year: typeof entry.year === 'number' ? entry.year : undefined,
            release_year: typeof entry.release_year === 'number' ? entry.release_year : undefined,
            imageUrl: typeof entry.imageUrl === 'string' ? entry.imageUrl : undefined,
            similarity_score: typeof entry.similarity_score === 'number' ? entry.similarity_score : undefined,
            status: typeof entry.status === 'string' ? entry.status : undefined,
            curation_stage: typeof entry.curation_stage === 'string' ? entry.curation_stage : undefined,
          }))
        );
        setAllowCreate(data.allowCreate ?? true);
        setHighestScore(data.highestScore || 0);

        // Mostrar form si no hay resultados exactos o si allowCreate es true
        if (data.allowCreate && query.trim()) {
          setShowSuggestForm(true);
        } else {
          setShowSuggestForm(false);
        }
      } catch (err) {
        // No mostrar error si fue cancelado
        if (err instanceof Error && err.name !== 'AbortError') {
          console.error('Search error:', err);
          setError('No se pudo buscar. Verifica que el servicio de colecciones esté activo.');
          setResults([]);
        }
      } finally {
        setLoading(false);
      }
    }, 600); // Debounce de 600ms

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [query]);

  const handleSuggestFormCreate = async (createdCollection: any) => {
    onCreateNew?.(createdCollection);
    setQuery('');
    setResults([]);
    setShowSuggestForm(false);
  };

  const handleAddToInventory = async (collection: Collection) => {
    onAddToInventory?.(collection);
  };

  return (
    <div className="w-full space-y-4">
      {/* Search Input */}
      <div className="relative">
        <Input
          placeholder="Buscar colección..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="w-full"
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />
        )}
      </div>

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {error}
        </div>
      )}

      {/* Search Results with Similarity Scores */}
      {results.length > 0 && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-muted-foreground">
              {allowCreate ? 'Colecciones similares' : 'Resultados exactos'}
            </h3>
            {highestScore > 0.85 && (
              <Badge variant="destructive" className="gap-1">
                <AlertTriangle className="h-3 w-3" />
                Posible duplicado
              </Badge>
            )}
          </div>

          {!allowCreate && highestScore >= 0.85 && (
            <div className="flex items-start gap-2 rounded-lg border border-yellow-500/50 bg-yellow-500/10 p-3 text-sm">
              <Info className="h-4 w-4 flex-shrink-0 text-yellow-600 mt-0.5" />
              <div>
                <p className="font-medium text-yellow-900 dark:text-yellow-100">
                  Encontramos una colección muy similar
                </p>
                <p className="text-yellow-800 dark:text-yellow-200 mt-1">
                  Revisa los resultados antes de crear una nueva. Si decides crearla, entrará en
                  revisión de curación para evitar duplicados.
                </p>
              </div>
            </div>
          )}

          {results.map((collection) => (
            <button
              key={collection.id}
              className="w-full text-left rounded-lg border p-3 hover:bg-accent transition"
              onClick={() => onSelectCollection?.(collection)}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{collection.name}</p>
                    {collection.similarity_score !== undefined && (
                      <Badge
                        variant={
                          collection.similarity_score >= 0.9
                            ? 'destructive'
                            : collection.similarity_score >= 0.7
                            ? 'default'
                            : 'secondary'
                        }
                        className="text-xs"
                      >
                        {Math.round(collection.similarity_score * 100)}% similar
                      </Badge>
                    )}
                    {collection.status === 'PENDING' && (
                      <Badge variant="outline" className="text-xs">
                        En revisión
                      </Badge>
                    )}
                  </div>
                  {collection.description && (
                    <p className="text-sm text-muted-foreground mt-1">{collection.description}</p>
                  )}
                  <div className="mt-2 flex items-center gap-2">
                    {(collection.year || collection.release_year) && (
                      <Badge variant="secondary">
                        {collection.year || collection.release_year}
                      </Badge>
                    )}
                    {collection.itemsCount !== undefined || collection.totalItems !== undefined ? (
                      <Badge variant="outline">
                        {collection.itemsCount ?? collection.totalItems ?? 0} items
                      </Badge>
                    ) : null}
                  </div>
                </div>
                <Button
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddToInventory(collection);
                  }}
                >
                  <Plus className="mr-1 h-4 w-4" />
                  Agregar
                </Button>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Create/Suggest Collection Form - Absorbed from CollectionSuggestForm */}
      {showSuggestForm && (
        <CollectionSuggestForm
          query={query}
          resultsCount={results.length}
          highestScore={highestScore}
          onCreateNew={handleSuggestFormCreate}
          onAddToInventory={handleAddToInventory}
          onCancel={() => setShowSuggestForm(false)}
        />
      )}

      {/* Empty State with suggestion CTA */}
      {!loading && !results.length && query && !showSuggestForm && (
        <div className="space-y-3 rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground">
            No existe &quot;{query}&quot; en la base de datos.
          </p>
          <p className="text-sm text-muted-foreground">
            Puedes sugerirla y usarla completando el formulario.
          </p>
          <Button
            variant="outline"
            onClick={() => setShowSuggestForm(true)}
          >
            Sugerir esta colección
          </Button>
        </div>
      )}
    </div>
  );
}
