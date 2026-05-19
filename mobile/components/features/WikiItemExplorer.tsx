import { ItemCard } from '@/components/features/Item.card';
import { ItemList } from '@/components/features/Item.list';

type WikiItemEntry = {
  id: string;
  name: string;
  number?: number | string;
  imageUrl?: string;
  collectionName?: string;
  publisherName?: string;
  year?: number;
};

type WikiItemExplorerProps = {
  entry: WikiItemEntry;
  mode: 'card' | 'list';
  density: 'xs' | 'sm' | 'md';
  onLongPress?: () => void;
  isSingleColumn?: boolean;
  cardWidth?: number;
  imageHeight?: number;
};

export function WikiItemExplorer({
  entry,
  mode,
  density,
  onLongPress,
  isSingleColumn = false,
  cardWidth,
  imageHeight,
}: WikiItemExplorerProps) {
  if (mode === 'card') {
    return (
      <ItemCard
        id={entry.id}
        name={entry.name}
        number={entry.number}
        imageUrl={entry.imageUrl}
        collectionName={entry.collectionName}
        manufacturer={entry.publisherName}
        year={entry.year}
        owned
        onLongPress={onLongPress}
        delayLongPress={180}
        size={isSingleColumn ? 'md' : 'compact'}
        cardWidthOverride={!isSingleColumn ? cardWidth : undefined}
        imageHeightOverride={!isSingleColumn ? imageHeight : undefined}
        containerStyle={isSingleColumn ? { alignSelf: 'center' } : undefined}
      />
    );
  }

  return (
    <ItemList
      id={entry.id}
      name={entry.name}
      number={entry.number}
      imageUrl={entry.imageUrl}
      collectionName={entry.collectionName}
      manufacturer={entry.publisherName}
      year={entry.year}
      userStatus="OWNED"
      density={density}
      onLongPress={onLongPress}
      delayLongPress={180}
    />
  );
}
