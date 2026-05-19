'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { wikiApi } from '@collexionis/lib';
import { AlertCircle, Loader2, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SuggestionImageUploadField } from './SuggestionImageUploadField';

interface CollectionTag {
  id: string;
  name: string;
  slug: string;
  description?: string;
  similarity_score?: number;
}

interface CollectionTagAutocompleteProps {
  value: string;
  onChange: (tagId: string, tagName?: string) => void;
  collectionTypeId?: string;
  placeholder?: string;
}

export function CollectionTagAutocomplete({
  value,
  onChange,
  collectionTypeId,
  placeholder = 'Buscar categoría/etiqueta...',
}: CollectionTagAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CollectionTag[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedName, setSelectedName] = useState('');
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [suggestFormData, setSuggestFormData] = useState({ description: '', imageUrl: '' });
  const [suggestLoading, setSuggestLoading] = useState(false);
  const [suggestError, setSuggestError] = useState('');

  const debounceTimer = useRef<NodeJS.Timeout | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setShowDropdown(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Función de búsqueda
  const searchTags = useCallback(async (searchQuery: string) => {
    if (!searchQuery || searchQuery.length < 2) {
      setResults([]);
      return;
    }

    // Cancelar request anterior
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }

    abortControllerRef.current = new AbortController();
    setLoading(true);

    try {
      const data = await wikiApi.searchCollectionTags(searchQuery, collectionTypeId);
      console.log('[CollectionTag API response]:', { count: Array.isArray(data) ? data.length : 0 });
      setResults(
        (Array.isArray(data) ? data : []).map((entry) => ({
          id: String(entry.id || ''),
          name: String(entry.name || entry.title || entry.id || ''),
          slug: String(entry.slug || entry.name || entry.id || ''),
          description: typeof entry.description === 'string' ? entry.description : undefined,
          similarity_score: typeof entry.similarity_score === 'number' ? entry.similarity_score : undefined,
        }))
      );
    } catch (error: any) {
      if (error.name !== 'AbortError') {
        console.error('CollectionTag search error:', error);
        setResults([]);
      }
    } finally {
      setLoading(false);
    }
  }, [collectionTypeId]);

  // Debounce de búsqueda
  useEffect(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      searchTags(query);
    }, 400);

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [query, searchTags]);

  const handleSelect = (tag: CollectionTag) => {
    console.log('[CollectionTagAutocomplete] Selected:', tag.id, tag.name);
    onChange(tag.id, tag.name);
    setSelectedName(tag.name);
    setQuery('');
    setShowDropdown(false);
    setResults([]);
  };

  const handleSuggestTag = () => {
    if (!query || query.length < 2) {
      setSuggestError('El nombre debe tener al menos 2 caracteres');
      return;
    }
    // Abrir el formulario inline
    setShowSuggestForm(true);
  };

  const handleSuggestSubmit = async () => {
    setSuggestLoading(true);
    setSuggestError('');
    try {
      const newTag = await wikiApi.suggestCollectionTag({
        Name: query,
        Slug: query.toLowerCase().replace(/\s+/g, '-'),
        Description: suggestFormData.description || undefined,
        CollectionTypeId: collectionTypeId,
        ImageUrl: suggestFormData.imageUrl || undefined,
      });

      if (newTag?.id) {
        onChange(String(newTag.id), query);
        setSelectedName(query);
        setQuery('');
        setShowDropdown(false);
        setShowSuggestForm(false);
        setSuggestFormData({ description: '', imageUrl: '' });
      } else {
        throw new Error('La respuesta no contiene el ID del tag creado');
      }
    } catch (error) {
      setSuggestError(error instanceof Error ? error.message : 'Error desconocido');
      console.error('[CollectionTagAutocomplete] Error suggesting tag:', error);
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    setQuery(newQuery);
    setShowDropdown(true);
    setSuggestError('');

    if (!newQuery) {
      onChange('', '');
      setSelectedName('');
      setResults([]);
      setShowDropdown(false);
    } else if (selectedName && newQuery !== selectedName) {
      onChange('', '');
      setSelectedName('');
    }
  };

  return (
    <div className="relative" ref={dropdownRef}>
      <div className="relative">
        <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-primary" />
        <Input
          type="text"
          value={selectedName || query}
          onChange={handleInputChange}
          onFocus={() => query && setShowDropdown(true)}
          placeholder={placeholder}
          className="pl-10 pr-10 bg-background text-foreground placeholder:text-muted-foreground border border-border focus:border-primary focus:ring-2 focus:ring-primary/40"
        />
        {loading && (
          <Loader2 className="absolute right-3 top-1/2 transform -translate-y-1/2 h-4 w-4 animate-spin text-primary" />
        )}
      </div>

      {/* Dropdown de resultados */}
      {showDropdown && results.length > 0 && (
        <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-lg shadow-xl max-h-72 overflow-y-auto">
          {results.map((tag) => (
            <button
              type="button"
              key={tag.id}
              onClick={() => handleSelect(tag)}
              className="w-full px-4 py-3 text-left hover:bg-primary/10 border-b border-border last:border-b-0 transition-colors"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="font-medium text-foreground">{tag.name}</div>
                  {tag.description && <div className="text-xs text-muted-foreground mt-1">{tag.description}</div>}
                </div>
                {tag.similarity_score !== undefined && (
                  <span className="text-primary font-semibold text-xs flex-shrink-0">{Math.round(tag.similarity_score * 100)}%</span>
                )}
              </div>
            </button>
          ))}
          {/* Mostrar opción de sugerir si no hay resultados perfectos */}
          {query.length >= 2 && !results.some(t => (t.similarity_score || 0) >= 0.95) && (
            <>
              <div className="border-t border-border"></div>
              <button
                type="button"
                onClick={handleSuggestTag}
                className="w-full px-4 py-2 text-sm text-left hover:bg-primary/10 transition-colors flex items-center gap-2"
              >
                <span className="font-semibold text-primary">✨ Sugerir "{query}"</span>
              </button>
            </>
          )}
          {suggestError && (
            <div className="px-4 py-2 text-xs text-destructive bg-destructive/10 border-t border-destructive/20">
              {suggestError}
            </div>
          )}
        </div>
      )}

      {/* Mensaje cuando no hay resultados */}
      {showDropdown && !loading && query.length >= 2 && results.length === 0 && (
        <div className="absolute z-50 w-full mt-1 bg-card border border-border rounded-lg shadow-xl p-4 space-y-3">
          <div className="flex items-center gap-2 text-muted-foreground">
            <AlertCircle className="h-4 w-4" />
            <span className="text-sm">No se encontraron etiquetas</span>
          </div>

          {suggestError && (
            <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 p-2 rounded">
              {suggestError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSuggestTag}
            className="w-full px-3 py-2 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 rounded transition-colors flex items-center justify-center gap-2"
          >
            <span>✨ Sugerir "{query}" como Etiqueta</span>
          </button>
        </div>
      )}

      {/* Formulario de Sugerencia Inline */}
      {showSuggestForm && (
        <div className="absolute z-50 w-full mt-2 bg-card border border-amber-200 dark:border-amber-900 rounded-lg shadow-xl p-4 space-y-3">
          <div className="flex items-center justify-between mb-3">
            <h4 className="font-semibold text-sm text-foreground">Sugerir: {query}</h4>
            <button
              onClick={() => setShowSuggestForm(false)}
              className="text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-2">
            <label className="text-xs font-medium text-foreground">Descripción</label>
            <Input
              type="text"
              placeholder="Descripción de la etiqueta"
              value={suggestFormData.description}
              onChange={(e) => setSuggestFormData({ ...suggestFormData, description: e.target.value })}
              className="text-sm"
            />
          </div>

          <SuggestionImageUploadField
            label="Imagen"
            value={suggestFormData.imageUrl}
            onChange={(url) => setSuggestFormData({ ...suggestFormData, imageUrl: url })}
            scope="wikiCollectionTagSuggestionImage"
            bucket="collection-images"
          />

          {suggestError && (
            <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 p-2 rounded">
              {suggestError}
            </div>
          )}

          <div className="flex gap-2 justify-end pt-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowSuggestForm(false)}
              disabled={suggestLoading}
            >
              Cancelar
            </Button>
            <Button
              type="button"
              size="sm"
              onClick={handleSuggestSubmit}
              disabled={suggestLoading}
            >
              {suggestLoading && <Loader2 className="h-3 w-3 animate-spin mr-1" />}
              {suggestLoading ? 'Enviando...' : 'Enviar'}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
