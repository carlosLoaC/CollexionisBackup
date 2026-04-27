/**
 * View Components Index
 *
 * Contenedor centralizado de todos los componentes de vista.
 * Las pages usan estos componentes dinámicamente según:
 * - El tipo de vista seleccionado (grid, list, checklist)
 * - El contexto (colecciones, items, vitrinas, mercado, etc)
 * - Los datos recibidos
 *
 * Estructura:
 * - CollectionCard/CollectionList: Para colecciones del usuario
 * - ItemCard/ItemList/ItemChecklist: Para items dentro de una colección
 * - ShowcaseCollectionCard/ShowcaseCollectionList: Para vitrinas (showcase)
 * - ShowcaseItemCard/ShowcaseItemList: Para items en vitrinas
 * - MarketListingCard/MarketListingList: Para items en el mercado
 *
 * Tipos centralizados en @/lib/types
 *
 * Las pages importan estos componentes y los renderizan dinámicamente:
 * import { CollectionCard, CollectionList } from '@/components/view';
 * import type { Collection } from '../../../../../shared/collexionis-shared';
 *
 * [En la page]
 * const [viewType, setViewType] = useState('grid');
 * return viewType === 'grid'
 *   ? <div>{collections.map(c => <CollectionCard {...c} />)}</div>
 *   : <div>{collections.map(c => <CollectionList {...c} />)}</div>
 */

// Collection views
export { CollectionCard } from './Collection.card';
export { CollectionList } from './Collection.list';
export { ShowcaseCollectionCard } from './ShowcaseCollection.card';
export { ShowcaseCollectionList } from './ShowcaseCollection.list';

// Item views
export { ClanSearchResult } from './Clan.searchResult';
export { CollectionTagSearchResult } from './CollectionTag.searchResult';
export { ItemCard } from './Item.card';
export { ItemChecklist } from './Item.checklist';
export { ItemList } from './Item.list';
export { OrganizationSearchResult } from './Organization.searchResult';
export { ProfileSearchResult } from './Profile.searchResult';
export { ShowcaseItemCard } from './ShowcaseItem.card';
export { ShowcaseItemList } from './ShowcaseItem.list';
// Component-specific types
export type { ItemCardProps } from './Item.card';
export type { ShowcaseItemCardProps } from './ShowcaseItem.card';

