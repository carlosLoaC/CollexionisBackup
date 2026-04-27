'use client';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { AuthContext } from '@/contexts/ActorContext';
import { Loader2 } from 'lucide-react';
import { useContext, useState } from 'react';

interface PublisherSuggestFormProps {
  onSuccess?: (id: string) => void;
  onCancel?: () => void;
}

interface FormData {
  name: string;
  slug: string;
  description: string;
  logoUrl?: string;
  websiteUrl?: string;
  countryCode?: string;
  foundedYear?: number;
}

export function PublisherSuggestForm({
  onSuccess,
  onCancel,
}: PublisherSuggestFormProps) {
  const authContext = useContext(AuthContext);
  const actorId = authContext?.activeActor?.id;
  const [formData, setFormData] = useState<FormData>({
    name: '',
    slug: '',
    description: '',
    logoUrl: '',
    websiteUrl: '',
    countryCode: '',
    foundedYear: undefined,
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: name === 'foundedYear' && value ? parseInt(value) : value,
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
      const response = await fetch('/api/wiki/publishers', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Actor-Id': actorId,
        },
        body: JSON.stringify(formData),
      });

      if (!response.ok) {
        throw new Error('Error al crear el editor');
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
      <h3 className="font-semibold text-foreground">Sugerir nuevo editor/publisher</h3>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Nombre *</label>
        <Input
          type="text"
          name="name"
          value={formData.name}
          onChange={handleInputChange}
          placeholder="ej. Editorial XYZ, Pokémon Company"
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
          placeholder="Descripción del editor/publisher"
          rows={3}
          className="w-full px-3 py-2 border border-border rounded-md bg-background text-foreground placeholder-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Logo URL</label>
        <Input
          type="url"
          name="logoUrl"
          value={formData.logoUrl || ''}
          onChange={handleInputChange}
          placeholder="https://ejemplo.com/logo.png"
        />
      </div>

      <div>
        <label className="block text-sm font-medium text-foreground mb-2">Website URL</label>
        <Input
          type="url"
          name="websiteUrl"
          value={formData.websiteUrl || ''}
          onChange={handleInputChange}
          placeholder="https://ejemplo.com"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="block text-sm font-medium text-foreground mb-2">Código de País</label>
          <Input
            type="text"
            name="countryCode"
            value={formData.countryCode || ''}
            onChange={handleInputChange}
            placeholder="ej. US, ES, JP"
            maxLength={2}
          />
        </div>

        <div>
          <label className="block text-sm font-medium text-foreground mb-2">Año de Fundación</label>
          <Input
            type="number"
            name="foundedYear"
            value={formData.foundedYear || ''}
            onChange={handleInputChange}
            placeholder="ej. 1995"
            min="1900"
            max={new Date().getFullYear()}
          />
        </div>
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

