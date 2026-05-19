import { CollectionCard } from '@/components/features/Collection.card';
import { CollectionList } from '@/components/features/Collection.list';

type WikiCollectionEntry = {
  id: string;
  name: string;
  imageUrl?: string;
  publisherName?: string;
  year?: number;
  itemsCount?: number;
  ownedItemsCount?: number;
};

type WikiCollectionExplorerProps = {
  entry: WikiCollectionEntry;
  mode: 'card' | 'list';
  density: 'xs' | 'sm' | 'md';
  onLongPress?: () => void;
  isSingleColumn?: boolean;
  cardWidth?: number;
  imageHeight?: number;
};

export function WikiCollectionExplorer({
  entry,
  mode,
  density,
  onLongPress,
  isSingleColumn = false,
  cardWidth,
  imageHeight,
}: WikiCollectionExplorerProps) {
  const totalItems = Math.max(0, entry.itemsCount ?? 0);
  const ownedItems = Math.max(0, entry.ownedItemsCount ?? 0);
  const completion = totalItems > 0 ? Math.round((ownedItems / totalItems) * 100) : 0;

  if (mode === 'card') {
    return (
      <CollectionCard
        id={entry.id}
        name={entry.name}
        imageUrl={entry.imageUrl}
        manufacturer={entry.publisherName}
        year={entry.year}
        itemsCount={totalItems}
        ownedItemsCount={ownedItems}
        completionPercentage={completion}
        size={isSingleColumn ? 'md' : 'compact'}
        onLongPress={onLongPress}
        delayLongPress={180}
        cardWidthOverride={!isSingleColumn ? cardWidth : undefined}
        imageHeightOverride={!isSingleColumn ? imageHeight : undefined}
        containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
      />
    );
  }

  return (
    <CollectionList
      id={entry.id}
      name={entry.name}
      imageUrl={entry.imageUrl}
      manufacturer={entry.publisherName}
      year={entry.year}
      totalItemsCount={totalItems}
      ownedItemsCount={ownedItems}
      completionPercentage={completion}
      density={density}
      onLongPress={onLongPress}
      delayLongPress={180}
    />
  );
}
