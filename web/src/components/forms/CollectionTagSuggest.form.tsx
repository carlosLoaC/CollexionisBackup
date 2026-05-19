'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthContext } from '@/contexts/ActorContext';
import { Loader2 } from 'lucide-react';
import { useContext, useEffect, useState } from 'react';

interface CollectionTagSuggestFormProps {
  collectionTypeId?: string;
  onSuccess?: (id: string) => void;
  onCancel?: () => void;
}

interface FormData {
  name: string;
  slug: string;
  description: string;
  collectionTypeId?: string;
  parentTagId?: string;
}

interface CollectionTag {
  id: string;
  name: string;
}

export function CollectionTagSuggestForm({
  collectionTypeId,
  onSuccess,
  onCancel,
}: CollectionTagSuggestFormProps) {
  const authContext = useContext(AuthContext);
  const actorId = authContext?.activeActor?.id;
  const [formData, setFormData] = useState<FormData>({
    name: '',
    slug: '',
    description: '',
    collectionTypeId: collectionTypeId,
  });
  const [parentTags, setParentTags] = useState<CollectionTag[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Cargar parent tags si se selecciona collectionTypeId
  useEffect(() => {
    if (formData.collectionTypeId) {
      loadParentTags(formData.collectionTypeId);
    }
  }, [formData.collectionTypeId]);

  const loadParentTags = async (typeId: string) => {
    try {
      const response = await fetch(`/api/wiki/collection-tags?collectionTypeId=${typeId}`);
      if (response.ok) {
        const data = await response.json();
        setParentTags(data || []);
      }
    } catch (err) {
      console.error('Error loading parent tags:', err);
    }
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value || undefined,
    }));

    // Auto-generate slug from name
    if (name === 'name') {
      setFormData((prev) => ({
        ...prev,
        slug: value.toLowerCase().replace(/\s+/g, '-').replace(/[^\w-]/g, ''),
      }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    if (!actorId) {
      setError('Usuario no autenticado');
      setLoading(false);
      return;
    }

    try {
      const payload = {
        Name: formData.name,
        Slug: formData.slug,
        Description: formData.description || undefined,
        CollectionTypeId: formData.collectionTypeId,
        ParentTagId: formData.parentTagId,
      };

      const response = await fetch('/api/wiki/collection-tags', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Actor-Id': actorId,
        },
        body: JSON.stringify(payload),
      });

      if (!response.ok) {
        throw new Error('Error al crear la etiqueta de colección');
      }

      const data = await response.json();
      onSuccess?.(data.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error desconocido');
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4 p-4 bg-card border border-border rounded-lg">
      <h3 className="font-semibold text-foreground">Sugerir nueva etiqueta de colección</h3>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Nombre *</label>
        <Input
          type="text"
          name="name"
          value={formData.name}
          onChange={handleInputChange}
          placeholder="ej. Legendarias, Primera Edición, Holográficas"
          required
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Slug</label>
        <Input
          type="text"
          name="slug"
          value={formData.slug}
          onChange={handleInputChange}
          placeholder="slug auto-generado"
          disabled
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Descripción</label>
        <textarea
          name="description"
          value={formData.description}
          onChange={handleInputChange}
          placeholder="Descripción de la etiqueta"
          rows={3}
          className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Tipo de Colección</label>
        <Input
          type="text"
          value={formData.collectionTypeId || ''}
          disabled
          placeholder="Tipo de colección"
          className="bg-muted"
        />
      </div>

      {parentTags.length > 0 && (
        <div>
          <label className="block text-sm font-medium text-foreground mb-2">Etiqueta Padre (Opcional)</label>
          <select
            name="parentTagId"
            value={formData.parentTagId || ''}
            onChange={handleInputChange}
            className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="">Ninguna</option>
            {parentTags.map((tag) => (
              <option key={tag.id} value={tag.id}>
                {tag.name}
              </option>
            ))}
          </select>
        </div>
      )}

      {error && <div className="text-sm text-red-500">{error}</div>}

      <div className="flex gap-2 justify-end">
        <Button type="button" variant="outline" onClick={onCancel} disabled={loading}>
          Cancelar
        </Button>
        <Button type="submit" disabled={loading}>
          {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
          {loading ? 'Creando...' : 'Crear'}
        </Button>
      </div>
    </form>
  );
}
