'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { collectionTypeCache } from '@/utils/search-cache';
import { wikiApi } from '@collexionis/lib';
import { AlertCircle, Loader2, Search, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SuggestionImageUploadField } from './SuggestionImageUploadField';

interface CollectionType {
  id: string;
  name: string;
  slug: string;
  description?: string;
  similarity_score?: number;
}

interface CollectionTypeAutocompleteProps {
  value: string;
  onChange: (typeId: string, typeName: string) => void;
  placeholder?: string;
}

export function CollectionTypeAutocomplete({
  value,
  onChange,
  placeholder = 'Buscar tipo (ej: figuritas, cartas, monedas)...',
}: CollectionTypeAutocompleteProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<CollectionType[]>([]);
  const [loading, setLoading] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedName, setSelectedName] = useState('');
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [suggestFormData, setSuggestFormData] = useState({ description: '', metadataType: 'json', metadataSchema: '{}', iconUrl: '' });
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

  // Función de búsqueda con caché y resolución semántica
  const searchCollectionTypes = useCallback(async (searchQuery: string) => {
    if (!searchQuery || searchQuery.length < 2) {
      setResults([]);
      return;
    }

    // Revisar caché primero
    const cached = collectionTypeCache.get(searchQuery);
    if (cached) {
      console.log('[CollectionType Cache HIT]:', searchQuery);
      setResults(cached.results);
      return;
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    abortControllerRef.current = new AbortController();
    setLoading(true);
    try {
      const data = await wikiApi.searchCollectionTypes(searchQuery);
      console.log('[CollectionTypeAutocomplete] API response:', { count: Array.isArray(data) ? data.length : 0 });
      const resultsArray = (Array.isArray(data) ? data : []).map((entry) => ({
        id: String(entry.id || ''),
        name: String(entry.name || entry.title || entry.id || ''),
        slug: String(entry.slug || entry.name || entry.id || ''),
        description: typeof entry.description === 'string' ? entry.description : undefined,
        similarity_score: typeof entry.similarity_score === 'number' ? entry.similarity_score : undefined,
      }));
      collectionTypeCache.set(searchQuery, {
        results: resultsArray,
        allowCreate: true,
        queryText: searchQuery,
        highestScore: 0,
      });
      setResults(resultsArray);
    } catch (error: any) {
      if (error.name !== 'AbortError') {
        setResults([]);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  // Debounce de búsqueda
  useEffect(() => {
    if (debounceTimer.current) {
      clearTimeout(debounceTimer.current);
    }

    debounceTimer.current = setTimeout(() => {
      searchCollectionTypes(query);
    }, 400);

    return () => {
      if (debounceTimer.current) {
        clearTimeout(debounceTimer.current);
      }
    };
  }, [query, searchCollectionTypes]);

  const handleSelect = (type: CollectionType) => {
    console.log('[CollectionTypeAutocomplete] handleSelect called with:', type);
    console.log('[CollectionTypeAutocomplete] Type ID:', type.id);
    console.log('[CollectionTypeAutocomplete] Type Name:', type.name);
    onChange(type.id, type.name);
    setSelectedName(type.name);
    setQuery('');
    setShowDropdown(false);
    setResults([]);
  };

  const handleSuggestCollectionType = () => {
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
      const data = await wikiApi.suggestCollectionType({
        Name: query,
        Description: suggestFormData.description,
        IconUrl: suggestFormData.iconUrl || undefined,
        MetadataType: 'OTHER',
      });

      onChange(String(data.id), query);
      setSelectedName(query);
      setQuery('');
      setShowDropdown(false);
      setShowSuggestForm(false);
      setSuggestFormData({ description: '', metadataType: 'json', metadataSchema: '{}', iconUrl: '' });
    } catch (error) {
      setSuggestError(error instanceof Error ? error.message : 'Error desconocido');
    } finally {
      setSuggestLoading(false);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newQuery = e.target.value;
    setQuery(newQuery);
    setShowDropdown(true);
    setSuggestError('');

    // Si se borra el input O si cambia de una selección existente, limpiar
    if (!newQuery) {
      onChange('', '');
      setSelectedName('');
      setResults([]);
      setShowDropdown(false);
    } else if (selectedName && newQuery !== selectedName) {
      // Usuario está escribiendo sobre una selección existente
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
          {results.map((type) => (
            <button
              type="button"
              key={type.id}
              onClick={() => handleSelect(type)}
              className="w-full px-4 py-3 text-left hover:bg-primary/10 border-b border-border last:border-b-0 transition-colors"
            >
              <div className="flex items-center justify-between gap-3">
                <div className="flex-1">
                  <div className="font-medium text-foreground">{type.name}</div>
                  {type.description && <div className="text-xs text-muted-foreground mt-1">{type.description}</div>}
                </div>
                {type.similarity_score !== undefined && (
                  <span className="text-primary font-semibold text-xs flex-shrink-0">{Math.round(type.similarity_score * 100)}%</span>
                )}
              </div>
            </button>
          ))}
          {/* Solo mostrar opción de sugerir si no hay resultados con 100% */}
          {query.length >= 2 && !results.some(t => (t.similarity_score || 0) >= 0.95) && (
            <>
              <div className="border-t border-border"></div>
              <button
                type="button"
                onClick={handleSuggestCollectionType}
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
            <span className="text-sm">No se encontraron tipos</span>
          </div>

          {suggestError && (
            <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 p-2 rounded">
              {suggestError}
            </div>
          )}

          <button
            type="button"
            onClick={handleSuggestCollectionType}
            className="w-full px-3 py-2 text-sm font-semibold bg-primary text-primary-foreground hover:bg-primary/90 rounded transition-colors flex items-center justify-center gap-2"
          >
            <span>✨ Sugerir "{query}" como Tipo</span>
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
              placeholder="Descripción del tipo"
              value={suggestFormData.description}
              onChange={(e) => setSuggestFormData({ ...suggestFormData, description: e.target.value })}
              className="text-sm"
            />
          </div>

          <SuggestionImageUploadField
            label="Ícono"
            value={suggestFormData.iconUrl}
            onChange={(url) => setSuggestFormData({ ...suggestFormData, iconUrl: url })}
            scope="wikiCollectionTypeSuggestionIcon"
            bucket="collection-images"
          />

          <div className="space-y-2">
            <label className="text-xs font-medium text-foreground">Tipo de Metadata</label>
            <select
              value={suggestFormData.metadataType}
              onChange={(e) => setSuggestFormData({ ...suggestFormData, metadataType: e.target.value })}
              className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground text-sm"
            >
              <option value="json">JSON Schema</option>
              <option value="flat">Flat Structure</option>
            </select>
          </div>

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
