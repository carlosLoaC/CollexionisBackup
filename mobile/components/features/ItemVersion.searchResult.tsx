import type { SearchResult } from '@collexionis/lib';
import { SearchResultRow } from './SearchResultRow';

export interface ItemVersionSearchResultProps {
  result: SearchResult;
  onAdd?: (itemVersionId: string) => Promise<void> | void;
  onSelect?: (itemVersionId: string) => void;
  isLoading?: boolean;
  isAdded?: boolean;
}

export function ItemVersionSearchResult({
  result,
  onAdd,
  onSelect,
  isLoading = false,
  isAdded = false,
}: ItemVersionSearchResultProps) {
  const data = result.data as { versionCode?: string; itemName?: string; collectionName?: string } | undefined;
  const subtitle = data?.versionCode ? `Version ${data.versionCode}` : result.context || 'Version';
  const meta = [data?.collectionName || '', data?.itemName || ''].filter(Boolean).join(' · ') || result.description;

  return (
    <SearchResultRow
      title={result.name}
      subtitle={subtitle}
      meta={meta}
      imageUrl={result.imageUrl}
      placeholderText="VER"
      onPress={() => onSelect?.(result.id)}
      actionLabel={onAdd ? (isAdded ? 'Agregado' : 'Agregar') : undefined}
      onActionPress={onAdd ? () => onAdd(result.id) : undefined}
      actionLoading={isLoading}
      actionVariant={isAdded ? 'success' : 'primary'}
      actionDisabled={isAdded}
    />
  );
}
