'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthContext } from '@/contexts/ActorContext';
import { Loader2 } from 'lucide-react';
import { useContext, useState } from 'react';

interface CollectionTypeSuggestFormProps {
  onSuccess?: (id: string) => void;
  onCancel?: () => void;
}

interface FormData {
  name: string;
  slug: string;
  description: string;
  metadataType: string;
  metadataSchema: string;
}

export function CollectionTypeSuggestForm({
  onSuccess,
  onCancel,
}: CollectionTypeSuggestFormProps) {
  const authContext = useContext(AuthContext);
  const actorId = authContext?.activeActor?.id;
  const [formData, setFormData] = useState<FormData>({
    name: '',
    slug: '',
    description: '',
    metadataType: 'json',
    metadataSchema: '{}',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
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
      const response = await fetch('/api/wiki/collection-types', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Actor-Id': actorId,
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        throw new Error('Error al crear el tipo de colección');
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
      <h3 className="font-semibold text-foreground">Sugerir nuevo tipo de colección</h3>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Nombre *</label>
        <Input
          type="text"
          name="name"
          value={formData.name}
          onChange={handleInputChange}
          placeholder="ej. Trading Cards, Figuritas"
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
          placeholder="Descripción del tipo de colección"
          rows={3}
          className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Tipo de Metadata</label>
        <select
          name="metadataType"
          value={formData.metadataType}
          onChange={handleInputChange}
          className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="json">JSON Schema</option>
          <option value="flat">Flat Structure</option>
        </select>
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Esquema de Metadata</label>
        <textarea
          name="metadataSchema"
          value={formData.metadataSchema}
          onChange={handleInputChange}
          placeholder='{"properties": {}}'
          rows={4}
          className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary font-mono text-xs"
        />
      </div>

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

