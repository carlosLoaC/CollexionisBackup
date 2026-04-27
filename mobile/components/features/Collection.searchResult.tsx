import type { SearchResult } from '@collexionis/lib';
import { SearchResultRow } from './SearchResultRow';

export interface CollectionSearchResultProps {
  result: SearchResult;
  onAdd?: (collectionId: string) => Promise<void> | void;
  onSelect?: (collectionId: string) => void;
  isLoading?: boolean;
  isAdded?: boolean;
}

export function CollectionSearchResult({
  result,
  onAdd,
  onSelect,
  isLoading = false,
  isAdded = false,
}: CollectionSearchResultProps) {
  const collectionData = result.data as {
    itemsCount?: number;
    publisherName?: string;
    year?: number | null;
    collectionTagName?: string | null;
  } | undefined;
  const subtitle = collectionData?.collectionTagName || 'Coleccion';
  const metaParts = [
    collectionData?.itemsCount !== undefined ? `${collectionData.itemsCount} items` : '',
    collectionData?.publisherName || '',
    collectionData?.year ? String(collectionData.year) : '',
  ].filter(Boolean);

  return (
    <SearchResultRow
      title={result.name}
      subtitle={subtitle}
      meta={metaParts.join(' · ') || result.description}
      imageUrl={result.imageUrl}
      placeholderText="COL"
      onPress={() => onSelect?.(result.id)}
      actionLabel={onAdd ? (isAdded ? 'Agregado' : 'Agregar') : undefined}
      onActionPress={onAdd ? () => onAdd(result.id) : undefined}
      actionLoading={isLoading}
      actionVariant={isAdded ? 'success' : 'primary'}
      actionDisabled={isAdded}
    />
  );
}
