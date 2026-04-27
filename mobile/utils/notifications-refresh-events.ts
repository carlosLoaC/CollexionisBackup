const listeners = new Set<() => void>();

export function emitNotificationsRefresh() {
  for (const listener of listeners) {
    listener();
  }
}

export function subscribeNotificationsRefresh(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
