import type { SearchResult } from '@collexionis/lib';
import { SearchResultRow } from './SearchResultRow';

export interface CollectionTagSearchResultProps {
  result: SearchResult;
  onSelect?: (tagId: string) => void;
}

export function CollectionTagSearchResult({ result, onSelect }: CollectionTagSearchResultProps) {
  const data = result.data as { totalCollections?: number } | undefined;
  const meta = data?.totalCollections !== undefined ? `${data.totalCollections} colecciones` : result.description;

  return (
    <SearchResultRow
      title={result.name}
      subtitle={result.context || 'Etiqueta'}
      meta={meta}
      imageUrl={result.imageUrl}
      placeholderText="#"
      onPress={() => onSelect?.(result.id)}
    />
  );
}
