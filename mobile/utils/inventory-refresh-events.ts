export type InventoryRefreshTopic = 'all' | 'collections' | 'items' | 'wishlist';

type InventoryRefreshListener = (topic: InventoryRefreshTopic) => void;

const listeners = new Set<InventoryRefreshListener>();

export function emitInventoryRefresh(topic: InventoryRefreshTopic = 'all'): void {
  listeners.forEach((listener) => {
    try {
      listener(topic);
    } catch {
      // ignore listener errors to avoid breaking other subscribers
    }
  });
}

export function subscribeInventoryRefresh(listener: InventoryRefreshListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function shouldRefreshForTopic(
  topic: InventoryRefreshTopic,
  acceptedTopics: InventoryRefreshTopic[]
): boolean {
  return topic === 'all' || acceptedTopics.includes(topic);
}
