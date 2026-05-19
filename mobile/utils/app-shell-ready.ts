import { useSyncExternalStore } from 'react';

// Tracks whether the launch/splash overlay has finished animating away.
// While the splash is still visible (or fading out), we are inside the
// "brand launch window": no in-app BrandedLoader should be drawn,
// because the splash itself IS the visual loading affordance. If a
// screen mounts during that window and renders a BrandedLoader behind
// the fading splash, the user sees a ghost spinner pop in for a frame
// or two before the real content reveal — that is the bug this signal
// exists to prevent.

let appShellReady = false;
const listeners = new Set<() => void>();

export function isAppShellReady(): boolean {
	return appShellReady;
}

export function setAppShellReady(): void {
	if (appShellReady) return;
	appShellReady = true;
	for (const listener of listeners) {
		try {
			listener();
		} catch {
			// listeners must not throw — swallow defensively
		}
	}
}

function subscribe(listener: () => void): () => void {
	listeners.add(listener);
	return () => {
		listeners.delete(listener);
	};
}

export function useAppShellReady(): boolean {
	return useSyncExternalStore(subscribe, () => appShellReady, () => appShellReady);
}
