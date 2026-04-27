import type * as ExpoUpdatesType from 'expo-updates';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

// Module-level constants — evaluated once at import time; avoids re-creation on every render
// and prevents spurious useEffect re-runs from non-stable deps.
const CHECK_COOLDOWN_MS = 60_000;
const OTA_DISABLED = process.env.EXPO_PUBLIC_DISABLE_OTA === '1';

/**
 * Hook para manejar Expo OTA updates en producción.
 *
 * Flujo:
 * 1. Verifica si hay updates disponibles al cargar la app
 * 2. Si encuentra una nueva versión, la descarga en background
 * 3. Cuando está lista, notifica al usuario para que reinicie
 * 4. En próxima apertura, la app carga la nueva versión
 */
export const useAppUpdates = () => {
	const isCheckingRef = useRef(false);
	const lastCheckRef = useRef(0);
	const updatesRef = useRef<typeof ExpoUpdatesType | null>(null);

	useEffect(() => {
		if (__DEV__) {
			console.log('[useAppUpdates] Skipping in development mode');
			return;
		}

		if (OTA_DISABLED) {
			console.log('[useAppUpdates] OTA disabled by EXPO_PUBLIC_DISABLE_OTA=1');
			return;
		}

		if (!updatesRef.current) {
			try {
				updatesRef.current = require('expo-updates') as typeof ExpoUpdatesType;
			} catch (error) {
				console.log('[useAppUpdates] expo-updates native module not available');
				console.error(error);
				return;
			}
		}

		const Updates = updatesRef.current;
		if (!Updates?.isEnabled) {
			console.log('[useAppUpdates] expo-updates is disabled in this build');
			return;
		}

		const checkAndApplyUpdates = async (reason: 'startup' | 'foreground') => {
			if (isCheckingRef.current) {
				return;
			}

			const now = Date.now();
			if (reason === 'foreground' && now - lastCheckRef.current < CHECK_COOLDOWN_MS) {
				return;
			}

			isCheckingRef.current = true;
			try {
				console.log(`[useAppUpdates] Checking for updates (${reason})...`);
				const updateCheck = await Updates.checkForUpdateAsync();

				if (updateCheck.isAvailable) {
					console.log('[useAppUpdates] Update available, fetching...');
					const updateFetch = await Updates.fetchUpdateAsync();

					if (updateFetch.isNew) {
						console.log('[useAppUpdates] New update downloaded, reloading app...');
						await Updates.reloadAsync();
					} else {
						console.log('[useAppUpdates] Update fetch finished but no new runtime payload');
					}
				} else {
					console.log('[useAppUpdates] Already up-to-date');
				}
			} catch (e) {
				console.error('[useAppUpdates] Update check failed:', e);
			} finally {
				lastCheckRef.current = Date.now();
				isCheckingRef.current = false;
			}
		};

		void checkAndApplyUpdates('startup');

		const appStateSubscription = AppState.addEventListener('change', (state) => {
			if (state === 'active') {
				void checkAndApplyUpdates('foreground');
			}
		});

		return () => {
			appStateSubscription.remove();
		};
	// No deps: constants are module-level; refs are excluded per React rules (they're mutable containers).
	}, []);
};
