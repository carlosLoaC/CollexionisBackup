/**
 * Inventory Display Models — PascalCase end-to-end.
 *
 * Historically these were camelCase shadow types produced by mappers.
 * Mappers have been deleted: consumers now use the contract types directly.
 *
 * `DisplayCollection` and `DisplayItem` remain as type aliases ONLY for
 * incremental migration of legacy import sites. New code should import
 * `UserCollectionResponse` / `UserItemResponse` from contracts.
 */

import type {
  UserCollectionResponse,
  UserItemResponse,
} from '../contracts/inventory.contracts';

export type DisplayCollection = UserCollectionResponse;
export type DisplayItem = UserItemResponse;

/**
 * Selection/Ownership status for UI
 */
export type OwnershipStatus = 'OWNED' | 'WISHLISTED' | 'MULTIPLE' | 'NONE';

export interface InventoryStats {
  TotalCollections: number;
  TotalItems: number;
  TotalEstimatedValue?: number;
  CompletionPercentageAvg?: number;
  NewItemsCount?: number;
  WishlistedCount?: number;
}
