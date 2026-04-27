'use client';

import { SearchResult } from '@collexionis/lib';

interface CollectionTagSearchResultProps {
  result: SearchResult;
  onSelect?: (result: SearchResult) => void;
}

export function CollectionTagSearchResult({ result, onSelect }: CollectionTagSearchResultProps) {
  const data = result.data;
  const tagMeta = [
    data && data.type === 'collectionTag' ? `#${data.slug}` : null,
    data && data.type === 'collectionTag' && typeof data.totalCollections === 'number'
      ? `${data.totalCollections} colecciones`
      : null,
  ].filter(Boolean);

  return (
    <button
      type="button"
      onClick={() => onSelect?.(result)}
      className="w-full rounded-lg border border-border p-3 text-left transition-all hover:bg-accent hover:shadow-md"
    >
      <p className="text-sm font-semibold line-clamp-1">{result.name}</p>
      <p className="text-xs text-muted-foreground line-clamp-1">Tag de coleccion</p>
      {tagMeta.length > 0 && (
        <p className="mt-1 text-xs text-muted-foreground/70 line-clamp-2">{tagMeta.join(' - ')}</p>
      )}
    </button>
  );
}
