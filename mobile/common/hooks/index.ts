/**
 * Mobile Common Hooks
 * Typed hooks for accessing inventory data with proper error handling
 *
 * ARCHITECTURE: Hooks return typed models (DisplayCollection, DisplayItem)
 * Consumers NEVER use raw API responses
 */

export { useMyCollections, type UseMyCollectionsOptions, type UseMyCollectionsResult } from './useMyCollections';
export { useMyItems, type UseMyItemsOptions, type UseMyItemsResult } from './useMyItems';
export { useInventoryMutations } from './useInventoryMutations';
