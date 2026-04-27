'use client';

import { Badge } from '@/components/ui/badge';
import { SearchResult } from '@collexionis/lib';

interface OrganizationSearchResultProps {
  result: SearchResult;
  onSelect?: (result: SearchResult) => void;
}

export function OrganizationSearchResult({ result, onSelect }: OrganizationSearchResultProps) {
  const data = result.data;
  const organizationMeta = [
    data && data.type === 'organization'
      ? data.source === 'publisher'
        ? 'Publisher'
        : 'Organizacion'
      : null,
    data && data.type === 'organization' ? data.organizationType : null,
    data && data.type === 'organization' && typeof data.totalCollections === 'number'
      ? `${data.totalCollections} colecciones`
      : null,
    data && data.type === 'organization' && typeof data.totalItems === 'number'
      ? `${data.totalItems} items`
      : null,
  ].filter(Boolean);

  const isVerified = Boolean(data && data.type === 'organization' && data.verified);

  return (
    <button
      type="button"
      onClick={() => onSelect?.(result)}
      className="w-full rounded-lg border border-border p-3 text-left transition-all hover:bg-accent hover:shadow-md"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold line-clamp-1">{result.name}</p>
          <p className="text-xs text-muted-foreground line-clamp-1">
            {result.context || 'Organizacion'}
          </p>
          {organizationMeta.length > 0 && (
            <p className="mt-1 text-xs text-muted-foreground/70 line-clamp-2">
              {organizationMeta.join(' - ')}
            </p>
          )}
        </div>
        {isVerified ? <Badge variant="secondary">Verificada</Badge> : null}
      </div>
    </button>
  );
}
