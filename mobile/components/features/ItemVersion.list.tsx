import { ItemList } from '@/components/features/Item.list';
import React from 'react';
import { GestureResponderEvent } from 'react-native';

type ItemVersionListProps = {
  id: string;
  name?: string;
  number?: string | number;
  versionCode?: string;
  imageUrl?: string;
  collectionName?: string;
  manufacturer?: string;
  year?: number;
  condition?: string;
  rarity?: string;
  userStatus?: 'NONE' | 'OWNED' | 'MULTIPLE' | 'WISHLISTED';
  userCopies?: number;
  density?: 'xs' | 'sm' | 'md' | 'lg';
  onSelect?: () => void;
  onLongPress?: (event: GestureResponderEvent) => void;
  delayLongPress?: number;
};

export function ItemVersionList({
  id,
  name,
  number,
  versionCode,
  ...props
}: ItemVersionListProps) {
  const resolvedName = String(name || '').trim() || 'Version';
  const resolvedNumber = number ?? versionCode;

  return (
    <ItemList
      {...props}
      id={id}
      name={resolvedName}
      number={resolvedNumber}
      nickname={undefined}
      statusLabel={undefined}
      infoLeadingRows={1}
    />
  );
}
