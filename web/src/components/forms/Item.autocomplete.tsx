'use client';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { wikiApi } from '@collexionis/lib';
import { AlertCircle, Loader2, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface Item {
  id: string;
  name: string;
  number?: string;
  description?: string;
  rarity?: string;
  collection_id?: string;
  collection?: {
    id: string;
    name: string;
  };
}

interface WikiSearchResponse {
  allowCreate: boolean;
  similarItems: Item[];
  queryText: string;
  highestScore?: number;
}

interface ItemSearchFormProps {
  onSelectItem?: (item: Item) => void;
  onCreateNew?: (data: any) => void;
  onAddToInventory?: (item: Item) => void;
}

export function ItemSearchForm({
  onSelectItem,
  onCreateNew,
  onAddToInventory,
}: ItemSearchFormProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Item[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

        const data = await wikiApi.searchItems(query);
        setResults(
          (Array.isArray(data.similarItems) ? data.similarItems : []).map((entry) => ({
            id: String(entry.id || ''),
            name: String(entry.name || entry.title || entry.id || ''),
            number: typeof entry.number === 'string' ? entry.number : undefined,
            description: typeof entry.description === 'string' ? entry.description : undefined,
            rarity: typeof entry.rarity === 'string' ? entry.rarity : undefined,
            collection_id: typeof entry.collection_id === 'string' ? entry.collection_id : undefined,
            collection: entry.collection && typeof entry.collection === 'object'
              ? {
                  id: String((entry.collection as Record<string, unknown>).id || ''),
                  name: String((entry.collection as Record<string, unknown>).name || ''),
                }
              : undefined,
          }))
        );
      } catch (err) {
        // No mostrar error si fue cancelado
        if (err instanceof Error && err.name !== 'AbortError') {
          console.error('Search error:', err);
          setError('No se pudo buscar. Verifica que el servicio de items esté activo.');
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

  const handleAddToInventory = async (item: Item) => {
    onAddToInventory?.(item);
  };

  return (
    <div className="w-full space-y-4">
      {/* Search Input */}
      <div className="relative">
        <Input
          placeholder="Buscar item..."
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

      {/* Search Results */}
      {results.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-sm font-semibold text-muted-foreground">
            Resultados encontrados
          </h3>

          {results.map((item) => (
            <button
              key={item.id}
              className="w-full text-left rounded-lg border p-3 hover:bg-accent transition"
              onClick={() => onSelectItem?.(item)}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="flex-1">
                  <div className="flex items-center gap-2">
                    <p className="font-medium">{item.name}</p>
                    {item.number && (
                      <Badge variant="secondary" className="text-xs">
                        #{item.number}
                      </Badge>
                    )}
                    {item.rarity && (
                      <Badge variant="outline" className="text-xs">
                        {item.rarity}
                      </Badge>
                    )}
                  </div>
                  {item.collection && (
                    <p className="text-sm text-muted-foreground mt-1">
                      Colección: {item.collection.name}
                    </p>
                  )}
                  {item.description && (
                    <p className="text-sm text-muted-foreground mt-1">{item.description}</p>
                  )}
                </div>
                <Button
                  size="sm"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleAddToInventory(item);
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

      {/* Empty State with suggestion CTA */}
      {!loading && !results.length && query && (
        <div className="space-y-3 rounded-lg border border-dashed p-8 text-center">
          <p className="text-muted-foreground">
            No encontramos &quot;{query}&quot; en la base de datos.
          </p>
          <p className="text-sm text-muted-foreground">
            Por favor, intenta con otro nombre o número de item.
          </p>
        </div>
      )}
    </div>
  );
}
