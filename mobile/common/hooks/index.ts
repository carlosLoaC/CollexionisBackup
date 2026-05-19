/**
 * Mobile Common Hooks
 * Typed hooks for accessing inventory data with proper error handling
 *
 * ARCHITECTURE: Hooks return typed models (DisplayCollection, DisplayItem)
 * Consumers NEVER use raw API responses
 */

export { useLibraryCollections, type UseLibraryCollectionsOptions, type UseLibraryCollectionsResult } from './useLibraryCollections';
export { useCollectionItems, type UseCollectionItemsOptions, type UseCollectionItemsResult } from './useCollectionItems';
export { useInventoryMutations } from './useInventoryMutations';
