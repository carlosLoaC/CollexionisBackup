/**
 * Mutation handlers registry.
 *
 * Wires the generic {@link mutation-outbox.ts} to concrete API endpoints and
 * defines the post-success behavior (clearing overlays so the server response
 * becomes the truth again).
 *
 * Call {@link bootMutationOutbox} once from the app entry point. Safe to call
 * multiple times; it is idempotent.
 */

import { inventoryApi } from '@collexionis/lib';

import { clearOverlay } from './entity-overlay';
import { registerMutationHandler, startMutationOutbox, type MutationEntry } from './mutation-outbox';

let booted = false;

async function handleUserItemUpdate(entry: MutationEntry): Promise<void> {
  await inventoryApi.updateInventoryItem(entry.targetId, entry.payload as any);
  // Server now reflects the patch — drop the overlay so subsequent refetches
  // are not shadowed by stale local values.
  clearOverlay('user_item', entry.targetId, Object.keys(entry.payload));
}

async function handleUserCollectionUpdate(entry: MutationEntry): Promise<void> {
  await inventoryApi.updateUserCollection(entry.targetId, entry.payload as any);
  clearOverlay('user_collection', entry.targetId, Object.keys(entry.payload));
}

export function bootMutationOutbox(): void {
  if (booted) return;
  booted = true;
  registerMutationHandler('user_item.update', handleUserItemUpdate);
  registerMutationHandler('user_collection.update', handleUserCollectionUpdate);
  startMutationOutbox();
}
