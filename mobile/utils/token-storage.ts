import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import type * as SecureStoreType from 'expo-secure-store';

type SecureStoreModule = typeof SecureStoreType;

let cachedSecureStore: SecureStoreModule | null | undefined;
let lastResolveAttemptAt = 0;
let warnedOnce = false;

const SECURE_STORE_RETRY_MS = 5_000;

function canUseNativeSecureStore(): boolean {
  const executionEnvironment = (Constants as { executionEnvironment?: string }).executionEnvironment;
  if (executionEnvironment === 'storeClient') {
    return false;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const core = require('expo-modules-core') as {
      NativeModulesProxy?: Record<string, unknown>;
    };
    const proxy = core?.NativeModulesProxy;
    return Boolean(proxy?.ExpoSecureStore || proxy?.ExponentSecureStore);
  } catch {
    return false;
  }
}

function resolveSecureStore(): SecureStoreModule | null {
  if (cachedSecureStore && cachedSecureStore !== null) {
    return cachedSecureStore;
  }

  const now = Date.now();
  if (cachedSecureStore === null && now - lastResolveAttemptAt < SECURE_STORE_RETRY_MS) {
    return null;
  }

  lastResolveAttemptAt = now;

  if (!canUseNativeSecureStore()) {
    cachedSecureStore = null;
    return null;
  }

  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const mod = require('expo-secure-store') as SecureStoreModule;
    if (
      mod &&
      typeof mod.getItemAsync === 'function' &&
      typeof mod.setItemAsync === 'function' &&
      typeof mod.deleteItemAsync === 'function'
    ) {
      cachedSecureStore = mod;
      return mod;
    }
  } catch {
    // ignore
  }

  cachedSecureStore = null;
  return null;
}

function maybeWarnMissingNativeModule() {
  if (warnedOnce) return;

  const executionEnvironment = (Constants as { executionEnvironment?: string }).executionEnvironment;
  if (executionEnvironment === 'storeClient') {
    return;
  }

  warnedOnce = true;

  const message =
    '[token-storage] expo-secure-store native module not available; falling back to AsyncStorage. ' +
    'Rebuild app binary after native dependency changes to restore SecureStore.';

  // In development this is expected in some runtimes; keep production as warning.
  // eslint-disable-next-line no-console
  if (__DEV__) console.log(message);
  // eslint-disable-next-line no-console
  else console.warn(message);
}

async function getKey(key: string): Promise<string | null> {
  const secureStore = resolveSecureStore();
  if (secureStore) {
    try {
      return await secureStore.getItemAsync(key);
    } catch {
      // If SecureStore exists but fails at runtime, fallback.
    }
  }

  maybeWarnMissingNativeModule();
  try {
    return await AsyncStorage.getItem(key);
  } catch {
    return null;
  }
}

async function setKey(key: string, value: string): Promise<void> {
  const secureStore = resolveSecureStore();
  if (secureStore) {
    try {
      await secureStore.setItemAsync(key, value, {
        // iOS-only; safe to pass when present.
        keychainAccessible: (secureStore as unknown as { WHEN_UNLOCKED_THIS_DEVICE_ONLY?: string })
          .WHEN_UNLOCKED_THIS_DEVICE_ONLY,
      } as unknown as SecureStoreType.SecureStoreOptions);
      return;
    } catch {
      // fall through
    }
  }

  maybeWarnMissingNativeModule();
  await AsyncStorage.setItem(key, value);
}

async function clearKey(key: string): Promise<void> {
  const secureStore = resolveSecureStore();
  if (secureStore) {
    try {
      await secureStore.deleteItemAsync(key);
      return;
    } catch {
      // fall through
    }
  }

  maybeWarnMissingNativeModule();
  try {
    await AsyncStorage.removeItem(key);
  } catch {
    // ignore
  }
}

// ─── Domain-specific exports ───────────────────────────────────────────────
// The auth token key is baked in here. No other module can write to this slot
// by passing an arbitrary key — they would have to import and call these named
// functions, making every write point traceable.
const AUTH_TOKEN_KEY = '@auth_token';

export async function getAuthToken(): Promise<string | null> {
  return getKey(AUTH_TOKEN_KEY);
}

export async function setAuthToken(value: string): Promise<void> {
  await setKey(AUTH_TOKEN_KEY, value);
}

export async function clearAuthToken(): Promise<void> {
  await clearKey(AUTH_TOKEN_KEY);
}
