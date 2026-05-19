// Lightweight pub/sub for bottom-menu tab presses.
// Used by tabs that need to react to a re-press of their own menu button
// (e.g. Search reopens its input bar when the Search tab is tapped again).

type TabPressListener = (tabKey: string) => void;

const listeners = new Set<TabPressListener>();

export function emitTabPress(tabKey: string): void {
  listeners.forEach((listener) => {
    try {
      listener(tabKey);
    } catch {
      // ignore listener errors to avoid breaking other subscribers
    }
  });
}

export function subscribeTabPress(listener: TabPressListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
