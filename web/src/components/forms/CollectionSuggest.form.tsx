'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthContext } from '@/contexts/ActorContext';
import { wikiApi } from '@collexionis/lib';
import { AlertCircle, AlertTriangle, Loader2 } from 'lucide-react';
import { useCallback, useContext, useState } from 'react';
import { CollectionTagAutocomplete } from './CollectionTag.autocomplete';
import { CollectionTypeAutocomplete } from './CollectionType.autocomplete';
import { PublisherAutocomplete } from './Publisher.autocomplete';
import { SuggestionImageUploadField } from './SuggestionImageUploadField';

interface CollectionSuggestFormProps {
  query: string;
  resultsCount: number;
  highestScore: number;
  onCreateNew: (createdCollection: any) => Promise<void>;
  onAddToInventory?: (collection: any) => Promise<void>;
  onCancel: () => void;
}

export function CollectionSuggestForm({
  query,
  resultsCount,
  highestScore,
  onCreateNew,
  onAddToInventory,
  onCancel,
}: CollectionSuggestFormProps) {
  // Obtener el usuario autenticado del contexto
  const authContext = useContext(AuthContext);
  const actorId = authContext?.activeActor?.id;

  // Utilidad local para generar slug consistente con el backend
  const toSlug = useCallback((name: string) => {
    return name
      .toLowerCase()
      .trim()
      .replace(/\s+/g, '-')
      .replace(/[^\w-]/g, '')
      .replace(/-+/g, '-');
  }, []);

  const [formData, setFormData] = useState({
    name: query,
    slug: toSlug(query),
    description: '',
    collectionTypeId: '',
    publisherId: '',
    collectionTagId: '',
    year: new Date().getFullYear(),
    edition: '',
    series: '',
    totalItems: '',
    hasNumbering: true,
    numberingType: 'NUMBERED',
    hasContainer: false,
    containerType: undefined,
    imageUrl: '',
  });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [submitMode, setSubmitMode] = useState<'suggest' | 'suggest-use'>('suggest');

  const handleInputChange = useCallback((field: string, value: any) => {
    setFormData((prev) => {
      // Si cambia el nombre, actualizamos el slug automáticamente para evitar inconsistencias
      if (field === 'name') {
        return { ...prev, name: value, slug: toSlug(String(value)) };
      }
      return { ...prev, [field]: value };
    });
  }, [toSlug]);

  const handleSubmit = async (event?: React.SyntheticEvent, modeOverride?: 'suggest' | 'suggest-use') => {
    event?.preventDefault();
    setError('');
    setLoading(true);
    const mode = modeOverride || submitMode;

    try {
      if (!actorId) {
        throw new Error('No se detectó usuario autenticado. Por favor inicia sesión.');
      }

      if (!formData.name.trim()) {
        throw new Error('El nombre de la colección es requerido');
      }

      if (!formData.collectionTypeId) {
        throw new Error('Debes seleccionar un tipo de colección');
      }

      if (!formData.publisherId) {
        throw new Error('Debes seleccionar un editor/publisher');
      }

      if (formData.hasContainer && !formData.containerType) {
        throw new Error('Debes seleccionar un tipo de contenedor');
      }

      // collectionTagId es opcional
      const payload = {
        collectionTypeId: formData.collectionTypeId,
        publisherId: formData.publisherId,
        name: formData.name.trim(),
        slug: formData.slug.trim() || toSlug(formData.name),
        collectionTagId: formData.collectionTagId || undefined,
        description: formData.description?.trim() || undefined,
        imageUrl: formData.imageUrl?.trim() || undefined,
        year: Number.isFinite(Number(formData.year)) ? Number(formData.year) : undefined,
        edition: formData.edition?.trim() || undefined,
        series: formData.series?.trim() || undefined,
        totalItems: formData.totalItems ? parseInt(formData.totalItems, 10) : undefined,
        hasNumbering: Boolean(formData.hasNumbering),
        numberingType: formData.hasNumbering ? formData.numberingType : 'NONE',
        hasContainer: Boolean(formData.hasContainer),
        containerType: formData.hasContainer ? formData.containerType || undefined : undefined,
        suggestedBy: actorId,
      };

      console.log('[CollectionSuggestForm] Submitting:', payload);

      // Usar wikiApi.suggestCollection desde lib
      const createdCollection = await wikiApi.suggestCollection(payload);
      console.log('[CollectionSuggestForm] Created successfully:', createdCollection.id);
      if (mode === 'suggest-use' && onAddToInventory) {
        await onAddToInventory(createdCollection);
      }
      await onCreateNew(createdCollection);
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Error desconocido al crear la sugerencia';
      console.error('[CollectionSuggestForm] Error:', errorMessage);
      setError(errorMessage);
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={(e) => handleSubmit(e)} className="space-y-4 rounded-lg border border-accent/30 bg-accent/5 p-6">
      <div className="flex items-start gap-2 rounded-lg border border-amber-500/50 bg-amber-500/10 p-3 text-sm">
        <AlertTriangle className="h-4 w-4 flex-shrink-0 text-amber-600 mt-0.5" />
        <div>
          <p className="font-medium text-amber-900 dark:text-amber-100">
            {highestScore > 0.85
              ? 'Posible colección duplicada'
              : resultsCount > 0
              ? 'Colección no encontrada'
              : 'Nueva colección'}
          </p>
          <p className="text-amber-800 dark:text-amber-200 mt-1 text-xs">
            Completa los campos para sugerir esta colección. Será revisada antes de ser publicada.
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-lg border border-destructive bg-destructive/10 p-3 text-sm text-destructive">
          <AlertCircle className="h-4 w-4 flex-shrink-0" />
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Nombre */}
        <div className="md:col-span-2">
          <label className="block text-sm font-medium mb-1">Nombre de la Colección *</label>
          <Input
            value={formData.name}
            onChange={(e) => handleInputChange('name', e.target.value)}
            placeholder="Ej: Marvel Trading Cards"
            required
          />
        </div>

        {/* Editor/Publisher */}
        <div>
          <label className="block text-sm font-medium mb-1">Editor/Publisher *</label>
          <PublisherAutocomplete
            value={formData.publisherId}
            onChange={(id) => handleInputChange('publisherId', id)}
            placeholder="Busca o crea un publisher..."
          />
        </div>

        {/* Tipo de Colección */}
        <div>
          <label className="block text-sm font-medium mb-1">Tipo de Colección *</label>
          <CollectionTypeAutocomplete
            value={formData.collectionTypeId}
            onChange={(id) => handleInputChange('collectionTypeId', id)}
            placeholder="Ej: Cartas, Figuritas, Monedas"
          />
        </div>

        {/* Etiqueta/Tag */}
        <div>
          <label className="block text-sm font-medium mb-1">Etiqueta/Categoría (Opcional)</label>
          <CollectionTagAutocomplete
            collectionTypeId={formData.collectionTypeId}
            value={formData.collectionTagId}
            onChange={(id) => handleInputChange('collectionTagId', id)}
            placeholder="Ej: Marvel Comics, Pokémon..."
          />
        </div>

        {/* Descripción */}
        <div className="md:col-span-2">
          <label className="block text-sm font-medium mb-1">Descripción</label>
          <textarea
            value={formData.description}
            onChange={(e) => handleInputChange('description', e.target.value)}
            placeholder="Descripción opcional de la colección..."
            className="w-full px-3 py-2 rounded border border-input bg-background text-sm resize-none h-20"
          />
        </div>

        <div className="md:col-span-2">
          <SuggestionImageUploadField
            label="Imagen de la colección"
            value={formData.imageUrl}
            onChange={(url) => handleInputChange('imageUrl', url)}
            scope="wikiCollectionSuggestionImage"
            bucket="collection-images"
          />
        </div>

        {/* Año */}
        <div>
          <label className="block text-sm font-medium mb-1">Año de Lanzamiento</label>
          <Input
            type="number"
            min="1900"
            max={new Date().getFullYear() + 5}
            value={formData.year}
            onChange={(e) => handleInputChange('year', parseInt(e.target.value) || 0)}
            placeholder="Año"
          />
        </div>

        {/* Edición */}
        <div>
          <label className="block text-sm font-medium mb-1">Edición</label>
          <Input
            value={formData.edition}
            onChange={(e) => handleInputChange('edition', e.target.value)}
            placeholder="Ej: 1st Edition"
          />
        </div>

        {/* Serie */}
        <div>
          <label className="block text-sm font-medium mb-1">Serie</label>
          <Input
            value={formData.series}
            onChange={(e) => handleInputChange('series', e.target.value)}
            placeholder="Ej: Series 1"
          />
        </div>

        {/* Total de Items */}
        <div>
          <label className="block text-sm font-medium mb-1">Total de Items</label>
          <Input
            type="number"
            min="0"
            value={formData.totalItems}
            onChange={(e) => handleInputChange('totalItems', e.target.value)}
            placeholder="Cantidad de items"
          />
        </div>

        {/* Tiene Numeración */}
        <div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={formData.hasNumbering}
              onChange={(e) => handleInputChange('hasNumbering', e.target.checked)}
              className="rounded border-input"
            />
            <span className="text-sm font-medium">Items Numerados</span>
          </label>
        </div>

        {/* Tiene Contenedor */}
        <div>
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={formData.hasContainer}
              onChange={(e) => handleInputChange('hasContainer', e.target.checked)}
              className="rounded border-input"
            />
            <span className="text-sm font-medium">Tiene Contenedor/Álbum</span>
          </label>
        </div>

        {/* Selector de tipo de contenedor */}
        {formData.hasContainer && (
          <div>
            <label htmlFor="containerType" className="block text-sm font-medium mb-2">
              Tipo de Contenedor
            </label>
            <select
              id="containerType"
              value={formData.containerType || ''}
              onChange={(e) => handleInputChange('containerType', e.target.value || undefined)}
              className="w-full rounded border border-input bg-background px-3 py-2 text-sm"
            >
              <option value="">-- Selecciona un tipo --</option>
              <option value="ALBUM">Álbum</option>
              <option value="BINDER">Carpeta/Clasificador</option>
              <option value="BOX">Caja</option>
              <option value="CASE">Estuche</option>
              <option value="FOLDER">Carpeta</option>
              <option value="FRAME">Marco</option>
            </select>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap gap-2 pt-4">
        <Button
          type="submit"
          disabled={loading}
          className="flex-1"
          variant="outline"
          onClick={() => setSubmitMode('suggest')}
        >
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {loading ? 'Creando...' : 'Sugerir Colección'}
        </Button>
        {onAddToInventory && (
          <Button
            type="button"
            disabled={loading}
            className="flex-1"
            variant="outline"
            onClick={() => handleSubmit(undefined, 'suggest-use')}
          >
            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {loading ? 'Creando...' : 'Sugerir y usar'}
          </Button>
        )}
        <Button
          type="button"
          variant="destructive"
          onClick={onCancel}
          disabled={loading}
        >
          Cancelar
        </Button>
      </div>
    </form>
  );
}
