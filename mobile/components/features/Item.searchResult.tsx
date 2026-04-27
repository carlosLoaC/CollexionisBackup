import type { SearchResult } from '@collexionis/lib';
import { SearchResultRow } from './SearchResultRow';

export interface ItemSearchResultProps {
  result: SearchResult;
  onAdd?: (itemId: string) => Promise<void> | void;
  onSelect?: (itemId: string) => void;
  isLoading?: boolean;
  isAdded?: boolean;
}

export function ItemSearchResult({
  result,
  onAdd,
  onSelect,
  isLoading = false,
  isAdded = false,
}: ItemSearchResultProps) {
  const itemData = result.data as {
    number?: string | number;
    collectionName?: string;
    publisherName?: string;
    year?: number | null;
  } | undefined;
  const contextParts = String(result.context || '')
    .split(' · ')
    .map((part) => part.trim())
    .filter(Boolean);
  const normalizedNumber = (() => {
    const raw = String(itemData?.number ?? '').trim().replace(/^#/, '');
    if (!raw) return undefined;
    if (/^\d+$/.test(raw)) return raw.padStart(3, '0');
    return raw;
  })();
  const title = normalizedNumber ? `${normalizedNumber} - ${result.name}` : result.name;
  const subtitle = itemData?.collectionName || contextParts[0] || 'Item';
  const publisher = itemData?.publisherName || contextParts[1] || '';
  const year = itemData?.year ? String(itemData.year) : '';
  const meta = [publisher, year].filter(Boolean).join(' · ') || result.description;

  return (
    <SearchResultRow
      title={title}
      subtitle={subtitle}
      meta={meta}
      imageUrl={result.imageUrl}
      placeholderText={normalizedNumber || 'ITM'}
      onPress={() => onSelect?.(result.id)}
      actionLabel={onAdd ? (isAdded ? 'Agregado' : 'Agregar') : undefined}
      onActionPress={onAdd ? () => onAdd(result.id) : undefined}
      actionLoading={isLoading}
      actionVariant={isAdded ? 'success' : 'primary'}
      actionDisabled={isAdded}
    />
  );
}
