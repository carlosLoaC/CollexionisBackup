import * as LocalAuthentication from 'expo-local-authentication';
import * as SecureStore from 'expo-secure-store';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';

type SavedCredentials = {
  email: string;
  password: string;
};

type BiometricState = {
  isChecking: boolean;
  hasHardware: boolean;
  isEnrolled: boolean;
  isEnabled: boolean;
  supportedTypes: LocalAuthentication.AuthenticationType[];
};

const ENABLED_KEY = '@biometric_login_enabled';
const EMAIL_KEY = '@biometric_login_email';
const PASSWORD_KEY = '@biometric_login_password';

async function readEnabledFlag(): Promise<boolean> {
  const raw = await SecureStore.getItemAsync(ENABLED_KEY);
  return raw === 'true';
}

async function readCredentials(): Promise<SavedCredentials | null> {
  const [email, password] = await Promise.all([
    SecureStore.getItemAsync(EMAIL_KEY),
    SecureStore.getItemAsync(PASSWORD_KEY),
  ]);

  if (!email || !password) return null;
  return { email, password };
}

async function clearStoredBiometricAccess() {
  await Promise.all([
    SecureStore.setItemAsync(ENABLED_KEY, 'false'),
    SecureStore.deleteItemAsync(EMAIL_KEY),
    SecureStore.deleteItemAsync(PASSWORD_KEY),
  ]);
}

export function useBiometrics() {
  const [state, setState] = useState<BiometricState>({
    isChecking: true,
    hasHardware: false,
    isEnrolled: false,
    isEnabled: false,
    supportedTypes: [],
  });

  const refreshStatus = useCallback(async () => {
    setState((prev) => ({ ...prev, isChecking: true }));

    try {
      const [hasHardware, isEnrolled, supportedTypes, isEnabled] = await Promise.all([
        LocalAuthentication.hasHardwareAsync(),
        LocalAuthentication.isEnrolledAsync(),
        LocalAuthentication.supportedAuthenticationTypesAsync(),
        readEnabledFlag(),
      ]);

      let enabledResolved = isEnabled;
      if (enabledResolved) {
        const credentials = await readCredentials();
        if (!credentials) {
          await clearStoredBiometricAccess();
          enabledResolved = false;
        }
      }

      setState({
        isChecking: false,
        hasHardware,
        isEnrolled,
        supportedTypes,
        isEnabled: enabledResolved,
      });
    } catch {
      setState({
        isChecking: false,
        hasHardware: false,
        isEnrolled: false,
        supportedTypes: [],
        isEnabled: false,
      });
    }
  }, []);

  useEffect(() => {
    void refreshStatus();
  }, [refreshStatus]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void refreshStatus();
      }
    });

    return () => subscription.remove();
  }, [refreshStatus]);

  const isAvailable = useMemo(
    () => state.hasHardware && state.isEnrolled,
    [state.hasHardware, state.isEnrolled]
  );

  const authenticate = useCallback(async (promptMessage: string) => {
    if (!isAvailable) return false;

    const result = await LocalAuthentication.authenticateAsync({
      promptMessage,
      fallbackLabel: 'Usar codigo',
      disableDeviceFallback: false,
      cancelLabel: 'Cancelar',
    });

    return !!result.success;
  }, [isAvailable]);

  const enableBiometricLogin = useCallback(async (email: string, password: string) => {
    if (!email || !password || !isAvailable) return false;

    const approved = await authenticate('Confirmar acceso biometrico');
    if (!approved) return false;

    await Promise.all([
      SecureStore.setItemAsync(ENABLED_KEY, 'true'),
      SecureStore.setItemAsync(EMAIL_KEY, email),
      SecureStore.setItemAsync(PASSWORD_KEY, password),
    ]);

    setState((prev) => ({ ...prev, isEnabled: true }));
    return true;
  }, [authenticate, isAvailable]);

  const disableBiometricLogin = useCallback(async () => {
    await clearStoredBiometricAccess();

    setState((prev) => ({ ...prev, isEnabled: false }));
  }, []);

  const authenticateAndGetCredentials = useCallback(async () => {
    if (!isAvailable || !state.isEnabled) return null;

    const approved = await authenticate('Ingresar con biometria');
    if (!approved) return null;

    const credentials = await readCredentials();
    if (credentials) return credentials;

    await clearStoredBiometricAccess();
    setState((prev) => ({ ...prev, isEnabled: false }));
    return null;
  }, [authenticate, isAvailable, state.isEnabled]);

  return {
    ...state,
    isAvailable,
    refreshStatus,
    authenticate,
    enableBiometricLogin,
    disableBiometricLogin,
    authenticateAndGetCredentials,
  };
}
