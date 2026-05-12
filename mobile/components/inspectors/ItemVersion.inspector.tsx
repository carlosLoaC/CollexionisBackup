import { ItemInspector } from '@/components/inspectors/Item.inspector';
import type { ComponentProps } from 'react';

type ItemInspectorProps = ComponentProps<typeof ItemInspector>;

export type ItemVersionInspectorProps = ItemInspectorProps;

export function ItemVersionInspector(props: ItemVersionInspectorProps) {
  return <ItemInspector {...props} wishlistTargetType={props.wishlistTargetType ?? 'itemVersion'} />;
}
