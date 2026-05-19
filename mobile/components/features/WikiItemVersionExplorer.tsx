import { ItemVersionCard } from '@/components/features/ItemVersion.card';
import { ItemVersionList } from '@/components/features/ItemVersion.list';

type WikiItemVersionEntry = {
  id: string;
  name: string;
  versionCode?: string;
  imageUrl?: string;
  itemName?: string;
  collectionName?: string;
  publisherName?: string;
  year?: number;
};

type WikiItemVersionExplorerProps = {
  entry: WikiItemVersionEntry;
  mode: 'card' | 'list';
  density: 'xs' | 'sm' | 'md';
  onLongPress?: () => void;
  isSingleColumn?: boolean;
  cardWidth?: number;
  imageHeight?: number;
};

export function WikiItemVersionExplorer({
  entry,
  mode,
  density,
  onLongPress,
  isSingleColumn = false,
  cardWidth,
  imageHeight,
}: WikiItemVersionExplorerProps) {
  const displayName = entry.itemName || entry.name;
  const collectionLabel = entry.versionCode
    ? `Version ${entry.versionCode}`
    : entry.collectionName;

  if (mode === 'card') {
    return (
      <ItemVersionCard
        id={entry.id}
        name={displayName}
        versionCode={entry.versionCode}
        imageUrl={entry.imageUrl}
        collectionName={collectionLabel}
        manufacturer={entry.publisherName}
        year={entry.year}
        rarity={entry.name}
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
    <ItemVersionList
      id={entry.id}
      name={displayName}
      versionCode={entry.versionCode}
      imageUrl={entry.imageUrl}
      collectionName={collectionLabel}
      manufacturer={entry.publisherName}
      year={entry.year}
      rarity={entry.name}
      userStatus="OWNED"
      density={density}
      onLongPress={onLongPress}
      delayLongPress={180}
    />
  );
}
