import { getUserId } from './session';

type SessionChangeListener = (event: SessionChangeEvent) => void;

export interface SessionChangeEvent {
  type: 'login' | 'logout' | 'switch-user';
  previousUserId: string | null;
  currentUserId: string | null;
  timestamp: number;
}

class SessionChangeEmitter {
  private listeners: Set<SessionChangeListener> = new Set();
  private lastUserId: string | null = null;
  private checkInterval: ReturnType<typeof setInterval> | null = null;

  constructor() {
    if (typeof window === 'undefined') return;

    this.lastUserId = getUserId();

    if (typeof window !== 'undefined') {
      window.addEventListener('storage', this.handleStorageChange);
    }

    this.startPolling();
  }

  private startPolling = () => {
    if (typeof window === 'undefined') return;

    this.checkInterval = setInterval(() => {
      const currentUserId = getUserId();

      if (currentUserId !== this.lastUserId) {
        this.emitSessionChange({
          type: this.lastUserId && currentUserId ? 'switch-user' : (currentUserId ? 'login' : 'logout'),
          previousUserId: this.lastUserId,
          currentUserId,
          timestamp: Date.now(),
        });

        this.lastUserId = currentUserId;
      }
    }, 500);
  };

  private handleStorageChange = (e: StorageEvent) => {
    if (e.key === 'sb-access-token' && e.newValue !== e.oldValue) {
      const currentUserId = getUserId();
      if (currentUserId !== this.lastUserId) {
        this.emitSessionChange({
          type: this.lastUserId && currentUserId ? 'switch-user' : (currentUserId ? 'login' : 'logout'),
          previousUserId: this.lastUserId,
          currentUserId,
          timestamp: Date.now(),
        });

        this.lastUserId = currentUserId;
      }
    }
  };

  private emitSessionChange = (event: SessionChangeEvent) => {
    this.listeners.forEach((listener) => {
      try {
        listener(event);
      } catch {
      }
    });
  };

  public subscribe = (listener: SessionChangeListener): (() => void) => {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  };

  public destroy = () => {
    if (this.checkInterval) {
      clearInterval(this.checkInterval);
    }
    if (typeof window !== 'undefined') {
      window.removeEventListener('storage', this.handleStorageChange);
    }
    this.listeners.clear();
  };
}

let emitter: SessionChangeEmitter | null = null;

export function getSessionEmitter(): SessionChangeEmitter {
  if (!emitter && typeof window !== 'undefined') {
    emitter = new SessionChangeEmitter();
  }
  return emitter as SessionChangeEmitter;
}

export function onSessionChange(listener: SessionChangeListener): () => void {
  return getSessionEmitter().subscribe(listener);
}
